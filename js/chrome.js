/* Arcadian — en-tête et pied de page communs.
   Rôle : remplir <header data-chrome="nav"> et <footer data-chrome="footer"> de chaque page du site, poser en tête de
     <body> le lien d'évitement « Aller au contenu » vers <main> (seule source de ce lien, accueil compris), et sous
     l'en-tête le bandeau de réveil du serveur (id chrome-waking). Connecté, l'en-tête montre la photo du profil (ou
     l'initiale du pseudo), le pseudo et le solde dans le bouton du menu du compte (PROTOCOL.md §10.6, avatarUrl).
     Quand l'ordinateur garde une soirée (localStorage « arcadian.soiree »), un second bandeau, id chrome-soiree, en rappelle
     le code et le nombre de joueurs, avec « Retour à la soirée » (/play.html) et « Terminer » (question, puis
     /play.html?fin=<ticket>&retour=<page>). NOTE 2026-12 (fin de soirée sans page redondante, demande du propriétaire du
     2026-12-14) : l'écran hôte termine puis ramène ici ; l'avis « Soirée terminée » (arcadian.fin.ok) se lit une fois.
   Contrat : script classique, chargé après /js/config.js et /js/api.js. api.js est facultatif : sans lui, l'en-tête
     s'affiche déconnecté et rien ne part vers le serveur (c'est le cas de 404.html). Socle visuel dans /css/base.css,
     règles propres au menu et au pied de page dans STYLE ci-dessous.
   Invariants : liens en adresses absolues (404.html est servie à n'importe quelle adresse) ; la page courante est
     marquée aria-current ; un menu ouvert se referme par Échap, un clic ailleurs ou le choix d'un lien ; le bandeau de
     réveil ne suit que les événements d'api.js ; la connexion et la déconnexion passent par api.js, jamais par ce fichier ;
     le bandeau de soirée ne lit que code, date et joueurs du résumé : jamais le secret de l'hôte, jamais le réseau.
   Testé par : scripts/test-wake.js (bandeau de réveil) et scripts/test-api.js (parcours des pages, débordement à 390 px,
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
  const STUDIO_LINK = { href: '/studio.html', label: 'Studio' }
  const ACCOUNT_LINK = { href: '/account.html', label: 'Mon compte' }
  const LINKS = [GAMES_LINK, HOW_LINK, FAQ_LINK, STUDIO_LINK]
  // nofollow : la manette est fermée aux robots (robots.txt), rien à y suivre.
  const PLAY_LINKS = [{ ...GAMES_LINK, label: 'Tous les jeux' }, { href: '/jeux-de-soiree.html', label: 'Jeux de soirée' },
    HOW_LINK, { href: '/c.html', label: 'Rejoindre une partie', rel: 'nofollow' }]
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
.nav__links .nav__link { position: relative; }
.nav__links .nav__link[aria-current] { color: var(--text); }
.nav__links .nav__link[aria-current]::after { content: ''; position: absolute; left: 12px; right: 12px; bottom: 3px; height: 2px; background: var(--pink); box-shadow: var(--glow-pink); }
.chrome-menu { position: relative; display: flex; }
.chrome-menu__toggle::after { content: ''; border: 4px solid transparent; border-top-color: currentColor; margin-top: 4px; }
.chrome-menu--mobile .chrome-menu__toggle::after { display: none; }
.chrome-menu__burger { display: inline-grid; gap: 3px; width: 16px; }
.chrome-menu__burger span { height: 2px; background: currentColor; transition: transform 0.2s var(--ease), opacity 0.2s; }
.chrome-menu__toggle[aria-expanded='true'] .chrome-menu__burger span:nth-child(1) { transform: translateY(5px) rotate(45deg); }
.chrome-menu__toggle[aria-expanded='true'] .chrome-menu__burger span:nth-child(2) { opacity: 0; }
.chrome-menu__toggle[aria-expanded='true'] .chrome-menu__burger span:nth-child(3) { transform: translateY(-5px) rotate(-45deg); }
/* Douze « 0 » d'Orbitron en gras (0,8342 em chacun) et non 12ch : voir --ch-inter dans base.css, même raison. */
.chrome-menu__name { max-width: calc(12 * 0.8342em); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-transform: none; letter-spacing: 0.02em; }
.chrome-menu__credits { color: var(--green); font-variant-numeric: tabular-nums; white-space: nowrap; }
.chrome-menu__toggle:has(.chrome-menu__avatar) { padding-left: 5px; }
.chrome-menu__avatar { flex: none; display: inline-grid; place-items: center; width: 28px; height: 28px; overflow: hidden; border: 1px solid var(--cyan); border-radius: 6px; background: var(--card-2); box-shadow: var(--glow-cyan); color: var(--cyan); font: 400 11px/1 var(--font-pixel); }
.chrome-menu__avatar img { width: 100%; height: 100%; image-rendering: pixelated; }
.chrome-menu__panel { position: absolute; top: calc(100% + 8px); right: 0; min-width: 210px; padding: 6px; display: grid; gap: 2px; background: var(--card); border: 1px solid var(--line); border-radius: var(--radius-sm); box-shadow: 0 18px 40px rgba(0, 0, 0, 0.55); }
.chrome-menu__panel[hidden] { display: none; }
.nav__links .chrome-menu__panel .chrome-menu__item { display: flex; align-items: center; width: 100%; min-height: 44px; padding: 0 14px; border: 0; border-radius: 6px; background: transparent; color: var(--muted); font: 700 12px/1 var(--font-ui); letter-spacing: 0.1em; text-transform: uppercase; text-align: left; cursor: pointer; }
.nav__links .chrome-menu__panel .chrome-menu__item:hover, .nav__links .chrome-menu__panel .chrome-menu__item:focus-visible, .nav__links .chrome-menu__panel .chrome-menu__item[aria-current] { background: var(--card-2); color: var(--text); text-decoration: none; }
.nav__links .chrome-menu__panel .chrome-menu__item[aria-current] { box-shadow: inset 3px 0 0 var(--pink); }
.footer { padding: 48px 0 32px; }
.footer__in { display: grid; gap: 28px 40px; grid-template-columns: minmax(0, 1fr); }
.footer__nav { display: grid; gap: 20px 24px; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); }
.footer__logo { font: 400 13px/1 var(--font-pixel); color: var(--text); text-shadow: var(--glow-pink); }
.footer__logo:hover { text-decoration: none; }
.footer__brand p { margin: 14px 0 0; max-width: calc(36 * var(--ch-inter)); }
.footer__title { margin: 0 0 8px; color: var(--text); font: 700 11px/1.2 var(--font-ui); letter-spacing: 0.14em; text-transform: uppercase; }
.footer__list { list-style: none; margin: 0; padding: 0; display: grid; }
.footer__list a { display: inline-flex; align-items: center; min-height: 40px; color: var(--muted); }
.footer__list a:hover, .footer__list a[aria-current] { color: var(--text); }
/* Vingt-quatre fiches en une colonne allongeaient le pied de page d'un écran entier : toute la largeur, en colonnes. */
.footer__group--games { grid-column: 1 / -1; }
.footer__group--games .footer__list { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); column-gap: 24px; }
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

  // NOTE 2026-11 : bandeau « Soirée en cours ». L'ordinateur qui héberge la soirée en garde le résumé dans son navigateur
  // (localStorage « arcadian.soiree », JSON { code, secret, date, joueurs } écrit par sdk/host/shell.js) : chaque page du
  // site le rappelle ici, avec la porte de retour au salon et celle de la fin de soirée, que l'hôte traite (play.html).
  // Ce script ne lit que code, date et joueurs : le secret de l'hôte ne passe jamais par ici et rien ne part vers le serveur.
  const SOIREE_KEY = 'arcadian.soiree'
  const SOIREE_ID = 'chrome-soiree'
  // NOTE 2026-11 : 15 min, la grâce que le relais laisse à l'hôte d'une soirée (PARTY_GRACE_MS) : l'hôte publie la date
  //   de son dernier contact avec le relais, et passé ce délai les téléphones ont oublié le code. Avec les 6 h d'avant,
  //   le bandeau annonçait encore une soirée morte depuis longtemps.
  const SOIREE_TTL_MS = 15 * 60 * 1000
  const SOIREE_HOME = '/play.html'
  // NOTE 2026-11 (relecture de sécurité) : ?fin=1 seul terminait la soirée, et n'importe quelle page, même d'une autre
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
  const SOIREE_COUNT_KEYS = ['joueurs', 'players', 'n', 'count']

  // Résumé de la soirée gardée, ou null : rien de gardé, illisible, code mal formé, ou plus de contact avec le relais
  // depuis SOIREE_TTL_MS (même seuil que l'hôte, qui ouvre alors une nouvelle salle).
  function readSoiree() {
    let saved = null
    try { saved = JSON.parse(window.localStorage.getItem(SOIREE_KEY)) } catch { return null }
    if (!saved || typeof saved !== 'object') return null
    const code = String(saved.code || '').toUpperCase()
    const at = typeof saved.date === 'number' ? saved.date : Date.parse(saved.date)
    if (!/^[A-Z]{4}$/.test(code) || !Number.isFinite(at) || Date.now() - at > SOIREE_TTL_MS) return null
    let joueurs = null
    for (const key of SOIREE_COUNT_KEYS) {
      const n = Array.isArray(saved[key]) ? saved[key].length : saved[key]
      if (typeof n === 'number' && n >= 0) { joueurs = Math.min(99, Math.floor(n)); break }
    }
    return { code, joueurs }
  }

  function soireeBar() {
    const existing = document.getElementById(SOIREE_ID)
    if (existing) return existing
    const end = el('button', { type: 'button', class: 'btn btn--sm', text: 'Terminer' })
    // Le choix sans danger est le bouton plein : on ne ferme pas la soirée de tout le monde par un toucher distrait.
    const keep = el('button', { type: 'button', class: 'btn btn--sm btn--primary', text: 'Garder la soirée' })
    const yes = el('a', { class: 'btn btn--sm', href: SOIREE_HOME + '?fin=1' + backHere(), text: 'Oui, terminer' })
    const bar = el('div', { id: SOIREE_ID, class: 'soiree', role: 'region', 'aria-label': 'Soirée en cours', hidden: '' }, [
      el('div', { class: 'container soiree__in' }, [
        el('p', { class: 'soiree__info' }, [
          el('span', { class: 'soiree__live', 'aria-hidden': 'true' }),
          el('strong', { text: 'Soirée en cours' }),
          el('span', { class: 'soiree__code', title: 'Code de la soirée' }),
          el('span', { class: 'soiree__count' }),
          // NOTE 2026-12 : la grille de l'écran hôte est la seule liste des jeux pendant une soirée (FIN-DE-SOIREE.md).
          el('span', { class: 'soiree__hint', text: 'Pour changer de jeu, reviens à la soirée.' }),
        ]),
        el('div', { class: 'soiree__actions' }, [el('a', { class: 'btn btn--sm btn--primary', href: SOIREE_HOME, text: 'Retour à la soirée' }), end]),
        // Une fin de soirée déconnecte tous les téléphones : jamais d'un seul toucher, ni par une boîte du navigateur.
        el('div', { class: 'soiree__ask', role: 'group', 'aria-label': 'Fin de la soirée' }, [
          el('span', { class: 'soiree__text', text: 'Terminer la soirée pour tout le monde ?' }),
          el('div', { class: 'soiree__actions' }, [yes, keep]),
        ]),
      ]),
    ])
    // Sans sessionStorage, le lien reste /play.html?fin=1 : l'écran hôte pose alors lui-même la question.
    yes.addEventListener('click', (e) => {
      let ticket = ''
      try {
        const bytes = window.crypto.getRandomValues(new Uint8Array(16))
        ticket = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
        window.sessionStorage.setItem(SOIREE_TICKET_KEY, ticket)
      } catch { ticket = '' }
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
    // Sous le bandeau de réveil quand il existe : celui-là est passager, celui-ci reste tant que la soirée dure.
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
        el('p', { class: 'soiree__info', text: 'Soirée terminée : les téléphones ont été prévenus.' }),
      ]),
    ])
    const above = document.getElementById(WAKING_ID) || document.querySelector('[data-chrome="nav"]')
    if (above) above.after(note)
    else document.body.prepend(note)
    window.setTimeout(() => note.remove(), FIN_OK_MS)
  }

  function renderSoiree() {
    finNotice()
    const saved = readSoiree()
    if (!saved) {
      const gone = document.getElementById(SOIREE_ID)
      if (gone) {
        gone.hidden = true
        gone.removeAttribute('data-asking')
      }
      return
    }
    const bar = soireeBar()
    const n = saved.joueurs
    const count = bar.querySelector('.soiree__count')
    bar.querySelector('.soiree__code').textContent = saved.code
    count.hidden = n === null
    count.textContent = n === null ? '' : n === 0 ? 'Aucun joueur' : n + (n > 1 ? ' joueurs' : ' joueur')
    bar.hidden = false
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

  function creditsLabel(credits) {
    return credits + (credits > 1 ? ' crédits' : ' crédit')
  }

  // Press Start 2P n'a pas de capitales accentuées : seule une lettre sans accent passe en majuscule.
  function initialOf(name) {
    const first = Array.from(String(name || '').trim())[0] || '?'
    return /[a-z]/.test(first) ? first.toUpperCase() : first
  }

  // La photo du profil (PROTOCOL.md §10.6), celle que les autres voient dans le salon d'une partie ; sans photo, ou si
  // elle ne se charge pas, l'initiale du pseudo. avatarUrl est un chemin de l'API ou une adresse complète.
  function avatarBadge(user) {
    const badge = el('span', { class: 'chrome-menu__avatar', 'aria-hidden': 'true' })
    const showInitial = () => badge.replaceChildren(initialOf(user.name))
    if (!user.avatarUrl) {
      showInitial()
      return badge
    }
    const src = /^https?:\/\//.test(user.avatarUrl) ? user.avatarUrl : api().url(user.avatarUrl)
    const img = el('img', { src: src, alt: '', width: '28', height: '28', decoding: 'async' })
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
    // Connecté, l'en-tête montre qui l'on est : la photo (ou l'initiale) et le pseudo, à la place d'un simple lien.
    const toggle = [avatarBadge(user), el('span', { class: 'chrome-menu__name', text: user.name || 'Compte' })]
    if (Number.isFinite(user.credits)) toggle.push(el('span', { class: 'chrome-menu__credits', text: creditsLabel(user.credits) }))
    return [menu(toggle, 'Ouvrir le menu du compte', [...mobileLinks, link(ACCOUNT_LINK, 'chrome-menu__item'), logout], false)]
  }

  let renderedSession = ''

  function renderNav() {
    const header = document.querySelector('[data-chrome="nav"]')
    if (!header) return
    const session = api() ? api().session() : null
    renderedSession = JSON.stringify(session)
    // La classe va sur l'élément de la page : un bloc collant ne colle que dans son parent, ici <body>.
    header.classList.add('nav')
    const links = el('nav', { class: 'nav__links', 'aria-label': 'Navigation principale' }, [
      ...LINKS.map((item) => link(item, 'nav__link')),
      ...sessionControls(session),
    ])
    header.replaceChildren(el('div', { class: 'container nav__in' }, [
      el('a', { class: 'nav__logo', href: '/', 'aria-label': 'Arcadian, accueil', text: 'ARCADIAN' }),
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
    const session = api() ? api().session() : null
    const account = session ? ACCOUNT_LINK : { href: loginHref(), label: 'Connexion' }
    footer.classList.add('footer')
    footer.replaceChildren(el('div', { class: 'container footer__in' }, [
      el('div', { class: 'footer__brand' }, [
        el('a', { class: 'footer__logo', href: '/', 'aria-label': 'Arcadian, accueil', text: 'ARCADIAN' }),
        // NOTE 2026-11 : plus de « créés par IA » : l'IA de création n'est pas branchée (Studio en démonstration). Même texte
        // que FOOTER_TEXT de scripts/make-pages.js, qui écrit le pied de page statique que ce script remplace.
        el('p', { text: 'Des jeux rétro multijoueur. Le jeu sur un écran, ton téléphone pour manette, rien à installer.' }),
      ]),
      el('nav', { class: 'footer__nav', 'aria-label': 'Pied de page' }, [
        footerGroup('Jouer', PLAY_LINKS),
        footerGroup('Créer', [{ ...STUDIO_LINK, label: 'Le Studio (démo)' }, account]),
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
    renderSoiree()
    // L'écran de l'hôte, dans un autre onglet, met le résumé à jour : le bandeau suit sans recharger la page.
    window.addEventListener('storage', (e) => { if (e.key === SOIREE_KEY || e.key === null) renderSoiree() })
    // Page rendue par le cache de navigation (bouton Retour) : le résumé a pu changer pendant son absence.
    window.addEventListener('pageshow', (e) => { if (e.persisted) renderSoiree() })
    // Six heures sans activité : aucun événement ne le dit, le bandeau le vérifie donc lui-même chaque minute.
    window.setInterval(renderSoiree, 60000)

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
      if (!api() || JSON.stringify(api().session()) === renderedSession) return
      renderNav()
      renderFooter()
    }
    window.addEventListener('arcadian:session', syncNav)
    // Connexion ou déconnexion faite dans un autre onglet.
    window.addEventListener('storage', syncNav)

    // Le solde affiché vient de la session enregistrée ; un appel le rafraîchit et détecte un jeton expiré.
    if (api() && api().session()) api().me().catch(() => {})
  }

  // NOTE 2026-11 : le bandeau de soirée se pose dès l'exécution du script, l'en-tête étant déjà dans la page. Attendre
  // DOMContentLoaded le ferait arriver après un premier affichage et décalerait tout le contenu de sa hauteur (59 px).
  // init() le repose pour le cas d'un script chargé avant <body>.
  if (document.body) renderSoiree()
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
