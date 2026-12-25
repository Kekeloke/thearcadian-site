/* Arcadian — en-tête et pied de page communs.
   Rôle : remplir <header data-chrome="nav"> et <footer data-chrome="footer"> de chaque page du site, poser en tête de
     <body> le lien d'évitement « Aller au contenu » vers <main> (seule source de ce lien, accueil compris), et sous
     l'en-tête le bandeau de réveil du serveur (id chrome-waking). Connecté, l'en-tête montre le Skin du joueur (ou
     celui de départ, sans couleur) et le pseudo dans le bouton du menu du compte (PROTOCOL.md §87, user.skin). NOTE 2026-12
     (2.13.1, S46) : plus de solde de crédits dans l'en-tête, la création de jeux a quitté le site.
     Quand l'ordinateur garde un groupe vivant (localStorage « arcadian.soiree », règle de vie ArcadianGroupLife), un
     second bandeau, id chrome-soiree, en rappelle le nom, le code et le nombre de joueurs, avec « Reprendre »
     (/play.html) et « Fermer le groupe » (question, puis /play.html?fin=<ticket>&retour=<page>) ; sur une page qui a la
     place du ruban (#groupe-ruban), c'est js/groupe-ruban.js qui le montre, abonné à la même règle. NOTE 2026-12 (fin du groupe sans page redondante, demande du propriétaire du
     2026-12-14) : l'écran hôte termine puis ramène ici ; l'avis « Groupe fermé » (arcadian.fin.ok) se lit une fois.
   Contrat : script classique, chargé après /js/config.js et /js/api.js. api.js est facultatif : sans lui, l'en-tête
     s'affiche déconnecté et rien ne part vers le serveur (c'est le cas de 404.html). Socle visuel dans /css/base.css,
     règles propres au menu et au pied de page dans STYLE ci-dessous.
   Invariants : liens en adresses absolues (404.html est servie à n'importe quelle adresse) ; la page courante est
     marquée aria-current ; un menu ouvert se referme par Échap, un clic ailleurs ou le choix d'un lien ; le bandeau de
     réveil ne suit que les événements d'api.js ; la connexion et la déconnexion passent par api.js, jamais par ce fichier ;
     le bandeau du groupe ne lit que code, date, joueurs, jeu, nom et accès du résumé, jamais le secret de l'hôte ; il ne
     lit le réseau que par GET /api/groups (api.js), quand la date seule ne prouve pas que le groupe vit.
   Testé par : scripts/test-wake.js (bandeau de réveil), scripts/test-groupe-acces.js (règle de vie, bandeau, liens
     « Créer un groupe »), scripts/test-e2e.js (bandeau et fin du groupe) et scripts/test-api.js (parcours des pages, débordement à 390 px,
     politique CSP de production). Le contenu statique que scripts/make-pages.js écrit dans l'en-tête et le pied de page
     (pour les robots) est remplacé ici au chargement par les mêmes liens (NAV_LINKS et FOOTER_GROUPS, recopiés dans
     LINKS, PLAY_LINKS et INFO_LINKS), plus le compte ; la liste des jeux officiels est reprise du pied de page statique. */
(() => {
  // `match` : pages rattachées au même lien. La fiche d'un jeu fait partie du catalogue, le lien Jeux reste allumé.
  // NOTE 2026-11 : menu et pied de page recopient NAV_LINKS et FOOTER_GROUPS de scripts/make-pages.js (même ordre, mêmes
  // libellés, vérifié par scripts/test-pages.js). Ce script les remplaçait par une version plus courte : FAQ, À propos,
  // « Comment ça marche » et les fiches des jeux disparaissaient de la page que lisent Google et les visiteurs.
  // Un préfixe finissant par « / » rattache toute une rubrique : les fiches /jeux/<slug>.html allument « Jeux ».
  const GAMES_LINK = { href: '/games.html', label: 'Jeux', match: ['/game.html', '/jeux/'] }
  const HOW_LINK = { href: '/comment-ca-marche.html', label: 'Comment ça marche' }
  const FAQ_LINK = { href: '/faq.html', label: 'FAQ' }
  // NOTE 2026-12 (2.13.1, S46, décision du propriétaire du 2026-12-20) : le Studio quitte le site (DEPRECATED 2026-12,
  //   gardé au serveur) ; à sa place, une demande de jeu sur mesure à l'équipe, dans le pied de page seulement : le menu
  //   garde les quatre pages qui servent à jouer.
  const SUR_MESURE_LINK = { href: '/sur-mesure.html', label: 'Demander un jeu sur mesure' }
  const ACCOUNT_LINK = { href: '/account.html', label: 'Mon compte' }
  // NOTE 2026-12 (S7, contrat §1.1) : « Groupes » après « Jeux », comme NAV_LINKS de make-pages.js.
  const GROUPS_LINK = { href: '/groupes.html', label: 'Groupes' }
  const LINKS = [GAMES_LINK, GROUPS_LINK, HOW_LINK, FAQ_LINK]
  // NOTE 2026-12 (S7) : « Rejoindre une partie » (la manette, /c.html) devient « Rejoindre un groupe » (/groupes.html :
  //   code, liste et visionneur), comme FOOTER_GROUPS de make-pages.js.
  const PLAY_LINKS = [{ ...GAMES_LINK, label: 'Tous les jeux' }, { href: '/jeux-de-soiree.html', label: 'Jeux de soirée' },
    HOW_LINK, { ...GROUPS_LINK, label: 'Rejoindre un groupe' }]
  const INFO_LINKS = [{ href: '/faq.html', label: 'Questions fréquentes' }, { href: '/a-propos.html', label: 'À propos' }]
  const LEGAL_LINKS = [
    { href: '/legal.html#mentions', label: 'Mentions légales' },
    { href: '/legal.html#conditions', label: 'Conditions d’utilisation' },
    { href: '/legal.html#confidentialite', label: 'Confidentialité' },
  ]
  const PANEL_ID = 'chrome-menu-panel'

  // Le menu n'a pas de feuille de style à lui : ses règles voyagent avec le script pour qu'aucune page n'ait à les charger.
  // NOTE 2026-11 : base.css range les liens dans le menu sous 720 px ; avec « Comment ça marche » et le menu du compte,
  // ils ne tiennent plus sur une ligne avant 960 px. NOTE 2026-12 : connecté avec un pseudo de 12 signes, le menu du
  // compte sortait encore à droite jusqu'à 980 px environ : le seuil passe à 1024 px, repris ici et qui l'emporte.
  // Pied de page : la marque, puis une seule navigation dont les groupes se rangent en colonnes selon la largeur.
  const STYLE = `
[data-screen-part][hidden] { display: none; }
.group-screen__note { color: var(--muted); }
.nav__links .nav__link { position: relative; }
.nav__links .nav__link[aria-current] { color: var(--text); }
.nav__links .nav__link[aria-current]::after { content: ''; position: absolute; left: 12px; right: 12px; bottom: 3px; height: 2px; border-radius: 2px; background: var(--tube-cyan); box-shadow: var(--lueur-cyan); }
.chrome-menu { position: relative; display: flex; }
.chrome-menu__toggle::after { content: ''; border: 4px solid transparent; border-top-color: currentColor; margin-top: 4px; }
.chrome-menu--mobile .chrome-menu__toggle::after { display: none; }
.chrome-menu__burger { display: inline-grid; gap: 3px; width: 16px; }
.chrome-menu__burger span { height: 2px; background: currentColor; transition: transform 0.2s var(--ease), opacity 0.2s; }
.chrome-menu__toggle[aria-expanded='true'] .chrome-menu__burger span:nth-child(1) { transform: translateY(5px) rotate(45deg); }
.chrome-menu__toggle[aria-expanded='true'] .chrome-menu__burger span:nth-child(2) { opacity: 0; }
.chrome-menu__toggle[aria-expanded='true'] .chrome-menu__burger span:nth-child(3) { transform: translateY(-5px) rotate(-45deg); }
/* NOTE 2026-12-19 (2.13.1) : douze chiffres de Plus Jakarta Sans en gras (environ 0,625 em chacun, estimé, non mesuré à
   l'écran) et non 12ch, qui suit la police en cours et faisait sauter l'en-tête à son arrivée. Avant : douze « 0 »
   d'Orbitron (0,8342 em), une police que le site n'emploie plus. */
.chrome-menu__name { max-width: calc(12 * 0.625em); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-transform: none; letter-spacing: 0; }
.chrome-menu__toggle:has(.chrome-menu__avatar) { padding-left: 5px; }
.chrome-menu__avatar { flex: none; display: inline-grid; place-items: center; width: 28px; height: 28px; overflow: hidden; border: 1.5px solid var(--neon-cyan); border-radius: 50%; background: var(--surface-2); color: var(--neon-texte); font: 600 14px/1 var(--font-display); }
.chrome-menu__avatar img { width: 100%; height: 100%; object-fit: cover; }
.chrome-menu__avatar img.is-neutral { filter: grayscale(1) brightness(1.12) opacity(0.75); }
.chrome-menu__panel { position: absolute; top: calc(100% + 8px); right: 0; min-width: 210px; padding: 6px; display: grid; gap: 2px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-sm); box-shadow: var(--shadow-2); }
.chrome-menu__panel[hidden] { display: none; }
.nav__links .chrome-menu__panel .chrome-menu__item { display: flex; align-items: center; width: 100%; min-height: 44px; padding: 0 14px; border: 0; border-radius: 10px; background: transparent; color: var(--muted); font: 700 0.9375rem/1 var(--font-text); text-align: left; cursor: pointer; }
.nav__links .chrome-menu__panel .chrome-menu__item:hover, .nav__links .chrome-menu__panel .chrome-menu__item:focus-visible, .nav__links .chrome-menu__panel .chrome-menu__item[aria-current] { background: var(--surface-2); color: var(--text); text-decoration: none; }
.nav__links .chrome-menu__panel .chrome-menu__item[aria-current] { box-shadow: inset 3px 0 0 var(--neon-cyan); }
.footer { padding: 48px 0 32px; }
.footer__in { display: grid; gap: 28px 40px; grid-template-columns: minmax(0, 1fr); }
.footer__nav { display: grid; gap: 20px 24px; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); }
/* Le logotype du pied, le même que celui de l'en-tête, allumé (base.css, .nav__enseigne). */
.footer__logo { display: inline-flex; align-items: center; border-radius: 10px; }
.footer__logo:hover { text-decoration: none; }
.footer__brand p { margin: 14px 0 0; max-width: calc(36 * var(--ch-inter)); }
/* NOTE 2026-12 (2.13.1, S23, AV-41) : titres du pied en casse normale, sans espacement, comme les sur-titres (base.css,
   .eyebrow) : la vitrine relevait encore « JOUER », « CRÉER » en capitales espacées sur chaque page. */
.footer__title { margin: 0 0 8px; color: var(--text); font: 800 0.9375rem/1.2 var(--font-text); letter-spacing: 0; text-transform: none; }
.footer__list { list-style: none; margin: 0; padding: 0; display: grid; }
/* NOTE 2026-12-22 (2.13.2, capture 05 d'evenement.html, clé ecart-site-revue) : dans une colonne de 140 px, un lien de deux
   lignes (« Comment ça marche ») collait au suivant à l'interligne du texte (1,6) : on ne voyait plus où finissait un lien.
   Interligne serré dans le lien, marge en haut et en bas : l'écart entre deux liens dépasse celui de deux lignes. */
.footer__list a { display: inline-flex; align-items: center; min-height: 40px; padding-block: 6px; line-height: 1.3; color: var(--muted); }
.footer__list a:hover, .footer__list a[aria-current] { color: var(--text); }
/* Vingt-quatre fiches en une colonne allongeaient le pied de page d'un écran entier : toute la largeur, en colonnes. */
.footer__group--games { grid-column: 1 / -1; }
.footer__group--games .footer__list { display: flex; flex-wrap: wrap; gap: 0 20px; }
/* NOTE 2026-12 : sous 345 px, deux colonnes de 160 px ne tenaient plus et les 45 fiches passaient sur une seule : 1 800 px
   de pied de page au téléphone, contre le « pas de long défilement » du propriétaire (2026-12-19). Les noms se suivent
   désormais en lignes, chacun à sa largeur. */
.footer__group--games .footer__list a { min-height: 32px; font-size: 0.875rem; }
@media (max-width: 600px) { .footer { padding: 32px 0 24px; } .footer__in { gap: 22px; } .footer__list a { min-height: 36px; } }
.footer__legal { margin: 0; padding-top: 20px; border-top: 1px solid var(--line); font-size: 13px; }
@media (min-width: 860px) { .footer__in { grid-template-columns: minmax(240px, 1fr) 2fr; } .footer__legal { grid-column: 1 / -1; } }
@media (min-width: 1024px) { .chrome-menu--mobile, .nav__links .chrome-menu__panel .chrome-menu__item--mobile { display: none; } }
@media (max-width: 1023px) {
  .nav__links .nav__link { display: none; }
  .nav__links .chrome-menu__toggle { min-height: 44px; }
  .chrome-menu { position: static; }
  /* L'ombre décalée vers le bas assombrit la page sous le menu sans couvrir l'en-tête : le doigt sait où toucher. */
  .chrome-menu__panel { top: 100%; left: 0; right: 0; min-width: 0; max-height: calc(100vh - 64px); overflow-y: auto; padding: 8px var(--gutter) 16px; border-width: 0 0 1px; border-radius: 0; box-shadow: 0 100vmax 0 100vmax rgba(5, 5, 10, 0.6); }
  .nav__links .chrome-menu__panel .chrome-menu__item { min-height: 56px; padding: 0 16px; font-size: 14px; }
}
@media (max-width: 520px) { .chrome-menu__name { display: none; } }
/* Sous 430 px, le mot « Menu » se tait (le bouton garde son nom, aria-label) : l'enseigne et Connexion tiennent. */
@media (max-width: 430px) { .chrome-menu__label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; } }
`

  const api = () => window.ArcadianAPI || null

  // NOTE 2026-11 : l'API s'endort quand personne ne visite le site et met près d'une minute à repartir (voir api.js).
  // Ce bandeau rassure le visiteur pendant ce temps ; il suit les événements d'api.js, donc part dès que le serveur répond.
  const WAKING_ID = 'chrome-waking'
  const WAKING_LONG_MS = 30000

  function wakingBar() {
    const existing = document.getElementById(WAKING_ID)
    if (existing) return existing
    const bar = el('div', { id: WAKING_ID, class: 'waking', role: 'status' }, [
      el('span', { class: 'waking__dots', 'aria-hidden': 'true' }, [el('span'), el('span'), el('span')]),
      el('span', { class: 'waking__text' }),
      el('span', { class: 'waking__time', 'aria-hidden': 'true' }),
    ])
    const header = document.querySelector('[data-chrome="nav"]')
    if (header) header.after(bar)
    else document.body.prepend(bar)
    return bar
  }

  function showWaking(detail) {
    if (!document.body) return
    const bar = wakingBar()
    const elapsed = Math.max(0, Number(detail && detail.elapsed) || 0)
    const text = elapsed < WAKING_LONG_MS
      ? 'Le serveur se réveille, encore quelques secondes…'
      : 'Le serveur se réveille, c’est un peu plus long que d’habitude…'
    const line = bar.querySelector('.waking__text')
    // Un lecteur d'écran relit la zone à chaque changement : la phrase ne change que d'étape, le compteur reste muet.
    if (line.textContent !== text) line.textContent = text
    bar.querySelector('.waking__time').textContent = Math.floor(elapsed / 1000) + ' s'
    bar.hidden = false
  }

  function hideWaking() {
    const bar = document.getElementById(WAKING_ID)
    if (bar) bar.hidden = true
  }

  // Écoutes posées dès le chargement du script, avant init() : la page peut lancer ses lectures avant DOMContentLoaded.
  window.addEventListener('arcadian:waking', (e) => showWaking(e.detail))
  window.addEventListener('arcadian:waking-tick', (e) => showWaking(e.detail))
  window.addEventListener('arcadian:awake', hideWaking)
  window.addEventListener('arcadian:unreachable', hideWaking)

  // NOTE 2026-11 : bandeau « Groupe en cours ». L'ordinateur qui héberge le groupe en garde le résumé dans son navigateur
  // (localStorage « arcadian.soiree », écrit par sdk/host/shell.js, keepSoiree) : chaque page du site le rappelle ici,
  // avec la porte de retour au groupe et celle de sa fin, que l'hôte traite (play.html).
  // Ce script ne lit que code, date, compte, jeu, nom et accès : le secret de l'hôte ne passe jamais par ici.
  // NOTE 2026-12 (2.13.2, vague 2 point 5) : ce bandeau et le ruban « Ton groupe est ouvert » (js/groupe-ruban.js) ne font
  //   plus qu'un. La règle de vie est ici seule (window.ArcadianGroupLife) : un groupe ne s'annonce que s'il vit, écran
  //   qui bat depuis moins de FRESH_MS, ou groupe public ou à code encore dans GET /api/groups. La date seule (15 min)
  //   annonçait un groupe déjà brûlé, et « Retour au groupe » le faisait renaître sous un autre code. Une page qui a la
  //   place du ruban (#groupe-ruban : accueil, « Groupes ») le montre là ; ailleurs, ce bandeau sous l'en-tête. Jamais les
  //   deux. Le nom du groupe est dit dans les deux.
  const SOIREE_KEY = 'arcadian.soiree'
  const GROUP = (window.ArcadianTaxonomy && window.ArcadianTaxonomy.WORDS && window.ArcadianTaxonomy.WORDS.group) || 'groupe'
  const CAP_GROUP = GROUP.charAt(0).toUpperCase() + GROUP.slice(1)
  const SOIREE_ID = 'chrome-soiree'
  const RIBBON_SLOT_ID = 'groupe-ruban'
  // NOTE 2026-11 : 15 min, la grâce que le relais laisse à l'hôte d'un groupe (PARTY_GRACE_MS) : l'hôte publie la date
  //   de son dernier contact avec le relais, et passé ce délai les téléphones ont oublié le code. Avec les 6 h d'avant,
  //   le bandeau annonçait encore un groupe mort depuis longtemps.
  const SOIREE_TTL_MS = 15 * 60 * 1000
  // L'écran ouvert redit la date toutes les 60 s (KEEP_BEAT_MS de shell.js) : deux battements manqués, il n'est plus là.
  const FRESH_MS = 150 * 1000
  // Une lecture de la liste au plus toutes les 30 s par page : 30 lectures par minute et par adresse pour tout le foyer.
  const LOOK_MS = 30 * 1000
  const SOIREE_HOME = '/play.html'
  // NOTE 2026-11 (relecture de sécurité) : ?fin=1 seul terminait le groupe, et n'importe quelle page, même d'une autre
  //   origine, pouvait ouvrir ce lien. « Oui, terminer » pose donc un ticket tiré au hasard dans le sessionStorage de cet
  //   onglet, hors du préfixe arcadian.soiree. ; play.html ne termine sans redemander que sur ce ticket, puis l'efface.
  const SOIREE_TICKET_KEY = 'arcadian.fin'
  // Avis posé par l'écran hôte quand il revient ici après la fin (PROTOCOL §12.6) : lu puis effacé, montré FIN_OK_MS.
  const FIN_OK_KEY = 'arcadian.fin.ok'
  const FIN_OK_MS = 6000
  // Page d'où l'on termine, rendue à l'écran hôte par ?retour= : chemin du même site seulement, borné comme il le lit.
  const backHere = () => {
    const here = String(window.location.pathname || '/') + String(window.location.search || '')
    return here.startsWith('/') && !here.startsWith('//') && here.length <= 200 ? '&retour=' + encodeURIComponent(here) : ''
  }
  // Le nom du champ qui compte les joueurs n'était pas figé côté hôte quand ce bandeau a été écrit : un nombre ou une liste
  // sous l'un de ces noms. Sans compte lisible, le bandeau n'annonce que le code.
  const SOIREE_COUNT_KEYS = ['count', 'joueurs', 'players', 'n']

  // Ticket tiré au hasard, gardé dans cet onglet : l'écran hôte (takeTicket de shell.js) ne ferme ou ne remplace un
  // groupe sans redemander que sur lui. Chaîne vide sans sessionStorage : l'écran pose alors lui-même la question.
  function newTicket() {
    try {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16))
      const t = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
      window.sessionStorage.setItem(SOIREE_TICKET_KEY, t)
      return t
    } catch { return '' }
  }

  const fold = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

  // Résumé du groupe gardé, ou null : rien de gardé, illisible, code mal formé, entraînement seul, ou plus de contact avec
  // le relais depuis SOIREE_TTL_MS (même seuil que l'hôte, qui ouvre alors une nouvelle salle).
  function readKept() {
    let saved = null
    try { saved = JSON.parse(window.localStorage.getItem(SOIREE_KEY)) } catch { return null }
    if (!saved || typeof saved !== 'object') return null
    const code = String(saved.code || '').toUpperCase()
    const at = typeof saved.date === 'number' ? saved.date : Date.parse(saved.date)
    if (!/^[A-Z]{4}$/.test(code) || !Number.isFinite(at) || Date.now() - at > SOIREE_TTL_MS) return null
    const g = saved.group && typeof saved.group === 'object' ? saved.group : {}
    if (g.kind === 'practice') return null
    let count = null
    for (const key of SOIREE_COUNT_KEYS) {
      const n = Array.isArray(saved[key]) ? saved[key].length : saved[key]
      if (typeof n === 'number' && n >= 0) { count = Math.min(99, Math.floor(n)); break }
    }
    const name = typeof g.name === 'string' ? g.name.trim().slice(0, 24) : ''
    const access = ['public', 'code', 'private'].includes(g.access) ? g.access : ''
    const game = typeof saved.game === 'string' ? saved.game.trim().slice(0, 48) : ''
    // Pseudos des téléphones assis, repliés : seule clé qui relie une place du compte à ce groupe (holdsSeat).
    const members = (Array.isArray(saved.joueurs) ? saved.joueurs.slice(0, 16) : [])
      .map((p) => (p && typeof p.name === 'string' ? fold(p.name).slice(0, 12) : '')).filter(Boolean)
    return { code, date: at, count, name, access, game, members }
  }

  // Le groupe vit-il ? true, false, ou null (on ne sait pas encore : la liste n'est pas lue). Un groupe privé dont l'écran
  // est fermé ne se prouve pas ; un nom n'est porté que par un groupe à la fois (NAME_TAKEN, PROTOCOL §44.2).
  let rows = null
  let rowsAt = 0
  const needsList = (k) => Boolean(k) && Date.now() - k.date >= FRESH_MS && (k.access === 'public' || k.access === 'code') && Boolean(k.name)
  function alive(k) {
    if (!k) return false
    if (Date.now() - k.date < FRESH_MS) return true
    if (!needsList(k)) return false
    if (!rows) return null
    return rows.some((r) => r && r.access === k.access && fold(r.name) === fold(k.name) && (k.access !== 'public' || !r.code || r.code === k.code))
  }
  const judge = () => { const k = readKept(); return { k, live: alive(k) } }

  // La page « Groupes » lit déjà la liste toutes les 10 s et la passe par « arcadian:groups » : aucune lecture de plus.
  let fed = false
  const feeds = () => fed || Boolean(document.getElementById('groupes-list'))
  let looking = false
  let lookedAt = 0
  async function look() {
    const a = api()
    if (looking || Date.now() - lookedAt < LOOK_MS || !a || typeof a.get !== 'function') return
    looking = true
    try {
      const data = await a.get('/groups')
      rows = data && Array.isArray(data.groups) ? data.groups : []
      rowsAt = Date.now()
    } catch { /* relais injoignable : la dernière lecture reste, ou rien */ } finally {
      looking = false
      lookedAt = Date.now()
    }
    refreshLife()
  }

  // Abonnés : le bandeau ci-dessous et le ruban de groupe-ruban.js. Chacun reçoit { k, live } à chaque changement.
  const subs = []
  function refreshLife() {
    const s = judge()
    for (const f of subs) {
      try { f(s) } catch { /* un abonné fautif ne coupe pas les autres */ }
    }
    // La date seule ne suffit pas : une lecture de la liste, refaite quand la précédente a vieilli (groupe brûlé depuis).
    if (needsList(s.k) && !feeds() && (rows === null || Date.now() - rowsAt >= 2 * LOOK_MS)) look()
    return s
  }
  window.addEventListener('arcadian:groups', (e) => {
    const d = (e && e.detail) || {}
    fed = true
    if (d.ok && Array.isArray(d.rows)) { rows = d.rows; rowsAt = Date.now() }
    refreshLife()
  })

  // NOTE 2026-12 (2.13.2) : le ruban (ou ce bandeau) et le bandeau de l'écran distant (screen-hint.js, id screen-hint)
  //   parlaient tous deux du même groupe, l'un sous l'autre (doublon, et chevauchement, règle Y15). Quand la place du
  //   compte est dans le groupe que cet ordinateur tient, le bandeau du groupe garde la main et porte « Regarder ici »
  //   (ou « Se reconnecter », connexion Google perdue), et screen-hint.js se tait. Le relais ne rend jamais le code de
  //   salle avec une place (PROTOCOL §23.7.2) : la clé commune est le jeu en place et le pseudo de la place parmi les
  //   téléphones du résumé gardé. [inféré] Deux groupes au même jeu dont l'un aurait un téléphone au pseudo de la place
  //   se confondraient : « Regarder ici » paraîtrait alors sur ce bandeau au lieu du sien, et ouvrirait la même vue.
  function holdsSeat(seat) {
    const s = judge()
    const name = seat && typeof seat.name === 'string' ? fold(seat.name).slice(0, 12) : ''
    return s.live === true && Boolean(name) && fold(seat.game) === fold(s.k.game) && s.k.members.includes(name)
  }

  // Note et boutons que screen-hint.js confie au bandeau du groupe (window.ArcadianScreenHint, événement
  //   « arcadian:screen-hint », détail null ou { kind, note, watch, relogin }). Cachés tant qu'il ne confie rien,
  //   et toujours sans l'écran distant (screen-hint.js ne part pas sans ARCADIAN.SCREENS).
  function screenParts() {
    const note = el('span', { class: 'group-screen__note', 'data-screen-part': 'note', hidden: '' })
    const watch = el('button', { type: 'button', class: 'btn btn--sm', 'data-screen-part': 'regarder', text: 'Regarder ici', hidden: '' })
    const relogin = el('a', { class: 'btn btn--sm', 'data-screen-part': 'reconnecter', href: '/login.html?google=1', text: 'Se reconnecter', hidden: '' })
    const paint = (m) => {
      note.textContent = m && m.note ? m.note : ''
      note.hidden = !(m && m.note)
      watch.hidden = !(m && m.watch)
      relogin.hidden = !(m && m.relogin)
      if (m && m.relogin) relogin.setAttribute('href', m.relogin)
    }
    watch.addEventListener('click', () => {
      const hint = window.ArcadianScreenHint
      if (hint && typeof hint.open === 'function') hint.open(watch)
    })
    window.addEventListener('arcadian:screen-hint', (e) => paint(e && e.detail))
    const hint = window.ArcadianScreenHint
    paint(hint && typeof hint.merged === 'function' ? hint.merged() : null)
    return { note, watch, relogin }
  }

  window.ArcadianGroupLife = Object.freeze({
    home: SOIREE_HOME,
    state: judge,
    refresh: refreshLife,
    ticket: newTicket,
    backHere,
    holdsSeat,
    screenParts,
    subscribe(f) {
      if (typeof f !== 'function') return
      subs.push(f)
      refreshLife()
    },
  })

  function soireeBar() {
    const existing = document.getElementById(SOIREE_ID)
    if (existing) return existing
    // NOTE 2026-12 (S7, contrat §1.2 point 4) : « session » devient « groupe » (ArcadianTaxonomy.WORDS, chargé ou non
    //   selon la page : d'où le repli) ; « Terminer la session » devient « Fermer le groupe ».
    const end = el('button', { type: 'button', class: 'btn btn--sm', text: 'Fermer le ' + GROUP })
    // Le choix sans danger est le bouton plein : on ne ferme pas le groupe de tout le monde par un toucher distrait.
    const keep = el('button', { type: 'button', class: 'btn btn--sm btn--primary', text: 'Garder le ' + GROUP })
    const yes = el('a', { class: 'btn btn--sm', href: SOIREE_HOME + '?fin=1' + backHere(), text: 'Oui, fermer' })
    const screen = screenParts()
    const bar = el('div', { id: SOIREE_ID, class: 'soiree', role: 'region', 'aria-label': 'Ton ' + GROUP + ' ouvert', hidden: '' }, [
      el('div', { class: 'container soiree__in' }, [
        el('p', { class: 'soiree__info' }, [
          el('span', { class: 'soiree__live', 'aria-hidden': 'true' }),
          el('strong', { class: 'soiree__title', text: CAP_GROUP + ' en cours' }),
          el('span', { class: 'soiree__code', title: 'Code du ' + GROUP }),
          el('span', { class: 'soiree__count' }),
          // NOTE 2026-12 : la grille de l'écran hôte est la seule liste des jeux pendant un groupe (FIN-DE-SOIREE.md).
          el('span', { class: 'soiree__hint', text: 'Pour changer de jeu, reviens au ' + GROUP + '.' }),
          screen.note,
        ]),
        // NOTE 2026-12 (2.13.2, rf-textes-visibles T3) : « Reprendre », le mot du ruban du groupe ouvert (VAGUE-2 §5) pour le
        //   même lien sous le même titre ; « Retour au groupe » DEPRECATED 2026-12 ici (il reste celui de la pause).
        el('div', { class: 'soiree__actions' }, [el('a', { class: 'btn btn--sm btn--primary', href: SOIREE_HOME, text: 'Reprendre' }), screen.watch, screen.relogin, end]),
        // Une fin de groupe déconnecte tous les téléphones : jamais d'un seul toucher, ni par une boîte du navigateur.
        el('div', { class: 'soiree__ask', role: 'group', 'aria-label': 'Fermeture du ' + GROUP }, [
          el('span', { class: 'soiree__text', text: 'Fermer le ' + GROUP + ' pour tout le monde ?' }),
          el('div', { class: 'soiree__actions' }, [yes, keep]),
        ]),
      ]),
    ])
    // Sans sessionStorage, le lien reste /play.html?fin=1 : l'écran hôte pose alors lui-même la question.
    yes.addEventListener('click', (e) => {
      const ticket = newTicket()
      if (!ticket) return
      e.preventDefault()
      window.location.assign(SOIREE_HOME + '?fin=' + ticket + backHere())
    })
    // Le focus va sur le choix sans danger à l'ouverture de la question, et revient sur « Terminer » à sa fermeture.
    const ask = (on) => {
      bar.toggleAttribute('data-asking', on)
      if (on) keep.focus()
      else end.focus()
    }
    end.addEventListener('click', () => ask(true))
    keep.addEventListener('click', () => ask(false))
    bar.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.hasAttribute('data-asking')) ask(false) })
    // Sous le bandeau de réveil quand il existe : celui-là est passager, celui-ci reste tant que le groupe dure.
    const above = document.getElementById(WAKING_ID) || document.querySelector('[data-chrome="nav"]')
    if (above) above.after(bar)
    else document.body.prepend(bar)
    return bar
  }

  // Retour de l'écran hôte après « Terminer » : un avis passager à la place du bandeau, une seule fois.
  function finNotice() {
    let ok = false
    try {
      ok = window.sessionStorage.getItem(FIN_OK_KEY) !== null
      window.sessionStorage.removeItem(FIN_OK_KEY)
    } catch { ok = false }
    if (!ok || document.getElementById(SOIREE_ID + '-fin')) return
    const note = el('div', { id: SOIREE_ID + '-fin', class: 'soiree', role: 'status' }, [
      el('div', { class: 'container soiree__in' }, [
        el('p', { class: 'soiree__info', text: CAP_GROUP + ' fermé : les téléphones ont été prévenus.' }),
      ]),
    ])
    const above = document.getElementById(WAKING_ID) || document.querySelector('[data-chrome="nav"]')
    if (above) above.after(note)
    else document.body.prepend(note)
    window.setTimeout(() => note.remove(), FIN_OK_MS)
  }

  function renderSoiree(s) {
    finNotice()
    const { k, live } = s || judge()
    // Groupe qui ne se prouve pas vivant, ou page qui a la place du ruban (c'est lui qui parle) : le bandeau se tait.
    if (!k || live !== true || document.getElementById(RIBBON_SLOT_ID)) {
      const gone = document.getElementById(SOIREE_ID)
      if (gone) {
        gone.hidden = true
        gone.removeAttribute('data-asking')
      }
      return
    }
    const bar = soireeBar()
    const n = k.count
    const count = bar.querySelector('.soiree__count')
    bar.querySelector('.soiree__title').textContent = k.name ? 'Ton ' + GROUP + ' « ' + k.name + ' » est ouvert' : 'Ton ' + GROUP + ' est ouvert'
    bar.querySelector('.soiree__code').textContent = k.code
    count.hidden = n === null
    count.textContent = n === null ? '' : n === 0 ? 'Aucun joueur' : n + (n > 1 ? ' joueurs' : ' joueur')
    bar.hidden = false
  }
  subs.push(renderSoiree)

  // NOTE 2026-12 (2.13.2, vague 2 point 5) : les liens « Créer un groupe » des pages du site (FAQ, « Comment ça marche »,
  //   « Jeux de soirée ») menaient à /play.html nu, qui reprend le groupe gardé, même quitté ou brûlé. Ils portent
  //   data-groupe-lien et vont, au clic, au même endroit que la carte de la page « Groupes » : /play.html?nouvelle=<ticket>
  //   (un groupe neuf, ouvert aussitôt). « ecran » (« l'écran du groupe ») ramène à un groupe encore vivant au lieu d'en créer
  //   un. Sans script, leur adresse écrite reste /groupes.html.
  function groupLink(e) {
    const a = e.target && e.target.closest ? e.target.closest('a[data-groupe-lien]') : null
    if (!a) return
    if (a.getAttribute('data-groupe-lien') === 'ecran' && judge().live === true) {
      a.setAttribute('href', SOIREE_HOME)
      return
    }
    const t = newTicket()
    a.setAttribute('href', SOIREE_HOME + '?nouvelle=' + (t || '1'))
  }

  function el(tag, props, children) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(props || {})) {
      if (key === 'text') node.textContent = value
      else node.setAttribute(key, value)
    }
    node.append(...(children || []))
    return node
  }

  // NOTE 2026-12 (2.13.3, E24) : le logotype est le logo choisi par le propriétaire (web/assets/brand/logo.svg), décoratif
  //   ici : le lien porte déjà son nom ; le même que le bloc chrome de make-pages.js, allumé par base.css. DEPRECATED
  //   2026-12 : le monogramme suivi du mot « Arcadian » en Plus Jakarta Sans.
  function logotype(className) {
    return el('a', { class: className, href: '/', 'aria-label': 'Arcadian, accueil' }, [
      el('img', { class: 'nav__enseigne', src: '/assets/brand/logo.svg', alt: '', width: '200', height: '32' }),
    ])
  }

  function currentPath() {
    return window.location.pathname.replace(/\/index\.html$/, '/') || '/'
  }

  // 'page' pour la page elle-même, 'true' pour une page rattachée au lien : aria-current accepte les deux valeurs.
  function currentKind(item) {
    const here = currentPath()
    if (item.href === here) return 'page'
    return (item.match || []).some((m) => (m.endsWith('/') ? here.startsWith(m) : m === here)) ? 'true' : null
  }

  function link(item, className) {
    const a = el('a', { href: item.href, text: item.label })
    if (className) a.className = className
    if (item.rel) a.rel = item.rel
    const kind = currentKind(item)
    if (kind) a.setAttribute('aria-current', kind)
    return a
  }

  function setMenuOpen(root, open) {
    root.querySelector('.chrome-menu__panel').hidden = !open
    root.querySelector('.chrome-menu__toggle').setAttribute('aria-expanded', String(open))
  }

  function menu(toggleChildren, toggleLabel, items, mobileOnly) {
    const toggle = el('button', { type: 'button', class: 'btn btn--sm chrome-menu__toggle', 'aria-expanded': 'false', 'aria-controls': PANEL_ID, 'aria-label': toggleLabel }, toggleChildren)
    const panel = el('div', { class: 'chrome-menu__panel', id: PANEL_ID, hidden: '' }, items)
    const root = el('div', { class: mobileOnly ? 'chrome-menu chrome-menu--mobile' : 'chrome-menu' }, [toggle, panel])
    toggle.addEventListener('click', () => setMenuOpen(root, panel.hidden))
    // Un lien choisi referme le menu : vers une ancre de la même page, il masquerait sinon la section visée.
    panel.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('a')) setMenuOpen(root, false)
    })
    return root
  }

  function burger() {
    return el('span', { class: 'chrome-menu__burger', 'aria-hidden': 'true' }, [el('span'), el('span'), el('span')])
  }

  function loginHref() {
    const here = currentPath()
    // Revenir après connexion à la page d'où l'on vient, sauf depuis l'accueil, la page de connexion elle-même et une
    // page marquée data-no-return sur <body> (404.html : l'adresse inconnue ne mérite pas qu'on y revienne).
    if (here === '/' || here === '/login.html' || document.body.hasAttribute('data-no-return')) return '/login.html'
    return '/login.html?next=' + encodeURIComponent(window.location.pathname + window.location.search)
  }

  // NOTE 2026-12-19 (2.13.1) : même règle que la pastille du compte (account.js) ; la police pixel, sans capitales
  //   accentuées, a quitté le site : « élodie » s'affiche « É ».
  // Qui est connecté : la session du site (e-mail, Google), sinon le joueur entré par son nom de compte, qui n'en a pas
  // (2.14.0, D-401, PROTOCOL §88) ; sans lui, l'en-tête lui proposait encore « Connexion ».
  function whoIsIn() {
    const session = api() ? api().session() : null
    if (session || !api()) return session
    try {
      const p = JSON.parse(window.localStorage.getItem('arcadian.player') || 'null')
      if (!p || !(Number(p.exp) > Date.now())) return null
      const part = p.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      const { k } = JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)))
      return k === 'compte' ? { user: { name: String(p.name || '').slice(0, 24), skin: p.skin, color: p.color } } : null
    } catch { return null }
  }

  // NOTE 2026-12-25 : ce joueur n'a pas de GET /me ; l'en-tête lui montrait Bobine gris quel que soit son Skin. Son Skin et
  //   sa couleur se gardent à côté de son jeton, relus à chaque page et après un choix sur « Mes Skins » (arcadian:skin).
  async function refreshNamed(done) {
    if (!api() || api().session() || !whoIsIn()) return
    const read = () => JSON.parse(window.localStorage.getItem('arcadian.player') || 'null')
    try {
      const { token } = read()
      const res = await fetch(api().url('/players/me'), { headers: { Accept: 'application/json', Authorization: 'Bearer ' + token } })
      const { player } = await res.json()
      const p = read()
      // Déconnecté ou changé pendant la lecture : ce Skin n'est plus celui de personne ici.
      if (!res.ok || !player || !p || p.token !== token) return
      window.localStorage.setItem('arcadian.player', JSON.stringify({ ...p, skin: player.skin, color: player.color }))
      done()
    } catch { /* serveur muet ou stockage refusé : l'en-tête garde ce qu'il montre */ }
  }

  function initialOf(name) {
    const first = Array.from(String(name || '').trim())[0] || '?'
    return first.toLocaleUpperCase('fr')
  }

  // Le Skin du joueur relié au compte, à sa couleur (GET /me : user.skin, user.color) ; sans joueur, le
  // Skin de départ sans couleur (D-404, comme à l'écran) ; l'initiale ne reste que si l'image manque. NOTE 2026-12 (2.14.0) : la photo du profil est DEPRECATED 2026-12 ; image toute
  // faite plutôt que la bibliothèque, que les autres pages du site ne chargent pas.
  const START_SKIN = 'bobine' // LIST[0] de sdk/kernel/skins.js, vérifié par scripts/test-skins-compte.js
  function avatarBadge(user) {
    const badge = el('span', { class: 'chrome-menu__avatar', 'aria-hidden': 'true' })
    const showInitial = () => badge.replaceChildren(initialOf(user.name))
    const known = /^[a-z]{2,24}$/.test(user.skin || '')
    const color = known && Number.isInteger(user.color) && user.color >= 0 && user.color <= 9 ? user.color : 0
    const src = '/assets/skins/' + (known ? user.skin : START_SKIN) + '-' + color + '.png'
    const img = el('img', { class: known ? '' : 'is-neutral', src: src, alt: '', width: '28', height: '28', decoding: 'async' })
    img.addEventListener('error', showInitial, { once: true })
    badge.append(img)
    return badge
  }

  function sessionControls(session) {
    // Sous 1024 px, STYLE masque les liens texte : le menu les reprend pour que le téléphone garde une navigation.
    const mobileLinks = LINKS.map((item) => link(item, 'chrome-menu__item chrome-menu__item--mobile'))
    if (!session) {
      return [
        menu([burger(), el('span', { text: 'Menu' })], 'Ouvrir le menu', mobileLinks, true),
        el('a', { class: 'btn btn--sm btn--primary', href: loginHref(), text: 'Connexion' }),
      ]
    }
    const user = session.user || {}
    const logout = el('button', { type: 'button', class: 'chrome-menu__item', text: 'Déconnexion' })
    logout.addEventListener('click', () => api().logout())
    // Connecté, l'en-tête montre qui l'on est : son Skin et le pseudo, à la place d'un simple lien.
    const toggle = [avatarBadge(user), el('span', { class: 'chrome-menu__name', text: user.name || 'Compte' })]
    return [menu(toggle, 'Ouvrir le menu du compte', [...mobileLinks, link(ACCOUNT_LINK, 'chrome-menu__item'), logout], false)]
  }

  let renderedSession = ''

  function renderNav() {
    const header = document.querySelector('[data-chrome="nav"]')
    if (!header) return
    const session = whoIsIn()
    renderedSession = JSON.stringify(session)
    // La classe va sur l'élément de la page : un bloc collant ne colle que dans son parent, ici <body>.
    header.classList.add('nav')
    const links = el('nav', { class: 'nav__links', 'aria-label': 'Navigation principale' }, [
      ...LINKS.map((item) => link(item, 'nav__link')),
      ...sessionControls(session),
    ])
    header.replaceChildren(el('div', { class: 'container nav__in' }, [
      logotype('nav__logo'),
      links,
    ]))
  }

  function footerGroup(title, items, extraClass) {
    return el('div', { class: extraClass ? 'footer__group ' + extraClass : 'footer__group' }, [
      el('h2', { class: 'footer__title', text: title }),
      el('ul', { class: 'footer__list' }, items.map((item) => el('li', {}, [link(item)]))),
    ])
  }

  // Fiches des jeux officiels : chrome.js ne connaît pas le catalogue, il reprend la liste que make-pages.js a écrite dans
  // le pied de page statique, lue une seule fois (le pied de page est reconstruit à chaque changement de session).
  let officialGames = null

  function readOfficialGames(footer) {
    if (officialGames) return officialGames
    officialGames = Array.from(footer.querySelectorAll('a[href^="/jeux/"]'))
      .map((a) => ({ href: a.getAttribute('href'), label: a.textContent.trim() }))
      .filter((item) => item.label)
    return officialGames
  }

  function renderFooter() {
    const footer = document.querySelector('[data-chrome="footer"]')
    if (!footer) return
    const games = readOfficialGames(footer)
    const session = whoIsIn()
    const account = session ? ACCOUNT_LINK : { href: loginHref(), label: 'Connexion' }
    footer.classList.add('footer')
    footer.replaceChildren(el('div', { class: 'container footer__in' }, [
      el('div', { class: 'footer__brand' }, [
        logotype('footer__logo'),
        // NOTE 2026-11 : plus de « créés par IA ». NOTE 2026-12 (S46) : les jeux sont faits par l'équipe The Arcadian, sur
        // demande pour un jeu sur mesure. Même texte que FOOTER_TEXT de scripts/make-pages.js, qui écrit le pied de page
        // statique que ce script remplace.
        el('p', { text: 'Des jeux multijoueur entre amis. Le jeu sur un écran, ton téléphone pour manette, rien à installer.' }),
      ]),
      el('nav', { class: 'footer__nav', 'aria-label': 'Pied de page' }, [
        // NOTE 2026-12 (S46) : le compte (progression, or, groupes) suit les liens pour jouer ; le groupe « Créer » devient
        // « Sur mesure », comme FOOTER_GROUPS de make-pages.js.
        footerGroup('Jouer', [...PLAY_LINKS, account]),
        footerGroup('Sur mesure', [SUR_MESURE_LINK]),
        footerGroup('Informations', [...INFO_LINKS, ...LEGAL_LINKS]),
        // En dernier : le groupe prend toute la largeur, les trois autres gardent leur rangée.
        ...(games.length ? [footerGroup('Jeux officiels', games, 'footer__group--games')] : []),
      ]),
      el('p', { class: 'footer__legal', text: '© ' + new Date().getFullYear() + ' Arcadian. Service en préversion.' }),
    ]))
  }

  function closeMenuUnless(target) {
    const open = document.querySelector('.chrome-menu__panel:not([hidden])')
    if (open && !(target instanceof Node && open.parentNode.contains(target))) setMenuOpen(open.parentNode, false)
  }

  // Lien d'évitement, premier arrêt du clavier : il saute l'en-tête vers <main>, qui prend l'identifiant « contenu » s'il
  // n'en a pas. Le focus est posé par script plutôt que par l'ancre : l'adresse garde son fragment (legal.html#mentions)
  // et la tabulation repart bien du contenu. Visible au focus seulement (.skip, dans base.css).
  function skipLink() {
    const main = document.querySelector('main')
    if (!main) return
    if (!main.id) main.id = 'contenu'
    const skip = el('a', { class: 'skip', href: '#' + main.id, text: 'Aller au contenu' })
    skip.addEventListener('click', (e) => {
      e.preventDefault()
      // tabindex -1 : focalisable par script sans entrer dans l'ordre de tabulation.
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1')
      main.focus()
    })
    document.body.prepend(skip)
  }

  function init() {
    if (!document.getElementById('chrome-style')) {
      document.head.append(el('style', { id: 'chrome-style', text: STYLE }))
    }
    skipLink()
    renderNav()
    renderFooter()
    refreshLife()
    // L'écran de l'hôte, dans un autre onglet, met le résumé à jour : le bandeau suit sans recharger la page.
    window.addEventListener('storage', (e) => { if (e.key === SOIREE_KEY || e.key === null) refreshLife() })
    // Page rendue par le cache de navigation (bouton Retour) : le résumé a pu changer pendant son absence.
    window.addEventListener('pageshow', (e) => { if (e.persisted) refreshLife() })
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshLife() })
    // Un écran qui ne bat plus, une liste qui vieillit : aucun événement ne le dit, le bandeau le vérifie chaque minute.
    window.setInterval(refreshLife, 60000)
    document.addEventListener('click', groupLink)

    // Écoutes posées sur le document et non sur le menu : l'en-tête est reconstruit à chaque changement de session.
    document.addEventListener('pointerdown', (e) => closeMenuUnless(e.target))
    document.addEventListener('focusin', (e) => closeMenuUnless(e.target))
    document.addEventListener('keydown', (e) => {
      const open = document.querySelector('.chrome-menu__panel:not([hidden])')
      if (e.key !== 'Escape' || !open) return
      setMenuOpen(open.parentNode, false)
      open.parentNode.querySelector('.chrome-menu__toggle').focus()
    })

    // Reconstruire l'en-tête referme le menu : ne le faire que si la session affichée a réellement changé.
    // Le pied de page suit, pour son lien Connexion ou Mon compte.
    const syncNav = () => {
      if (!api() || JSON.stringify(whoIsIn()) === renderedSession) return
      renderNav()
      renderFooter()
    }
    window.addEventListener('arcadian:session', syncNav)
    window.addEventListener('arcadian:skin', () => refreshNamed(syncNav))
    // Connexion ou déconnexion faite dans un autre onglet.
    window.addEventListener('storage', syncNav)

    // Pseudo et Skin affichés viennent de la session enregistrée ; un appel les rafraîchit et détecte un jeton expiré.
    if (api() && api().session()) api().me().catch(() => {})
    else refreshNamed(syncNav)
  }

  // NOTE 2026-12 (2.13.3, E1, PROTOCOL §71.4) : un échec passager laissait un dessin du site absent jusqu'au rechargement.
  //   Une seule écoute, ici, sert toutes les pages : `error` ne remonte pas, d'où la capture. Images du site seulement.
  //   Mêmes délais que l'écran et la manette.
  const AGAIN_MS = [700, 2500, 7000]
  const lostImages = new Map()

  function imageAgain(img) {
    const src = img.getAttribute('src') || ''
    if (!src.startsWith('/assets/')) return
    const was = lostImages.get(img)
    const row = was && was.src === src ? was : { src: src, tries: 0, timer: 0 }
    lostImages.set(img, row)
    if (row.timer || row.tries >= AGAIN_MS.length) return
    row.timer = setTimeout(() => {
      row.timer = 0
      // Revenue entre-temps, ou en échec sous une autre adresse : la redemander la ferait clignoter pour rien.
      if (lostImages.get(img) !== row) return
      // La page a pu retirer l'image ou lui donner un repli : ce choix reste le sien.
      if (!img.isConnected || img.getAttribute('src') !== src) lostImages.delete(img)
      else img.setAttribute('src', src)
    }, AGAIN_MS[row.tries++])
  }

  function watchImages() {
    document.addEventListener('error', (e) => { if (e.target instanceof HTMLImageElement) imageAgain(e.target) }, true)
    document.addEventListener('load', (e) => { lostImages.delete(e.target) }, true)
    // Les images du HTML ont pu échouer avant ce script, placé en fin de page.
    for (const img of document.images) if (img.complete && !img.naturalWidth) imageAgain(img)
    window.addEventListener('online', () => {
      for (const [img, row] of [...lostImages]) if (!row.timer) { lostImages.delete(img); imageAgain(img) }
    })
  }
  watchImages()

  // NOTE 2026-11 : le bandeau du groupe se pose dès l'exécution du script, l'en-tête étant déjà dans la page. Attendre
  // DOMContentLoaded le ferait arriver après un premier affichage et décalerait tout le contenu de sa hauteur (59 px).
  // init() le repose pour le cas d'un script chargé avant <body>.
  if (document.body) refreshLife()
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
