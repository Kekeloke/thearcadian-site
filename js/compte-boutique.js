/*
   Rôle : section « Boutique » de la page du compte (2.13.1, S102) : solde d'or, cinq packs en cartes, écran de commande,
     confirmation. NOTE 2026-12 (S102, S103) : les achats passés se lisent dans « Historique » (compte-envoi.js, GET
     /api/gold/history, achats, envois et réceptions mêlés) : une seconde liste ici redirait la même chose.
   Contrat (notes/boutique, contrat commun) : GET /api/shop/packs (public) -> { mode, currency, packs } ;
     POST /api/shop/checkout { pack, idem } (plus terms: true et code? en « stripe ») ; solde lu dans
     GET /api/players/me/progress (champ gold). Jeton de joueur Google de `arcadian.player`, comme account-progress.js.
   Invariants :
     - aucun prix ni aucun nombre d'or écrit ici : tout vient de GET /api/shop/packs (server/shop/packs.js, source
       unique), formaté par Intl.NumberFormat fr-FR ; le serveur relit le pack, jamais ce que la page croit ;
     - une clé d'idempotence par commande, gardée pour toute relance de cette commande : un envoi perdu puis rejoué ne
       crédite jamais deux fois (même idem = même réponse) ; une nouvelle commande en tire une neuve ;
     - tout texte venu du serveur passe par textContent ; innerHTML ne pose que les dessins constants de ce fichier ;
     - le jeton ne part qu'en en-tête Authorization, jamais par ArcadianAPI (qui joindrait la session du site).
   Événement : `arcadian:gold` (detail { gold, from }) sur document, comme compte-envoi.js : émis après un achat (qui
     fait aussi relire l'historique), écouté pour suivre un envoi d'or (S103) ; `from` évite de se répondre à soi-même.
   NOTE 2026-12 (2.13.1, S102) : le mode du serveur (SHOP_MODE) décide : « essai » crédite pour de faux, « vitrine »
     montre tout le parcours sans rien débiter ni créditer, « stripe » part payer. La page suit le mode lu, mais la
     réponse de POST /checkout fait foi (un mode changé entre-temps se dit au paiement).
   NOTE 2026-12 (2.14.0, D-388, PROTOCOL §85) : en « stripe », la réponse porte l'adresse de la page de paiement ; la
     page n'y part que si elle est à https://checkout.stripe.com/ (aucune balise ni script de Stripe ici, la politique
     de sécurité du site ne s'ouvre à personne). Au retour (?achat=merci ou ?achat=annule), rien n'est cru sur l'adresse :
     l'achat gardé en sessionStorage (à défaut, le dernier de GET /shop/history) est relu au serveur (GET /shop/purchases/:id) jusqu'à ce qu'il le dise payé.
   NOTE 2026-12 (2.14.0, D-396) : en « stripe », la commande porte la case des conditions de vente (jamais précochée) et un
     champ « Code » replié. Le prix remisé vient de GET /api/shop/packs?code=, jamais d'un calcul d'ici, et se voit avant de
     partir payer. Un code changé prend une clé neuve (l'ancienne garde son prix) ; une fois parti payer, il ne change plus.
   NOTE 2026-12 (2.14.0, D-429) : un code peut rendre le pack gratuit : « Recevoir mon or » crédite tout de suite, sans page de
     paiement, et la case ne demande plus que l'accord aux conditions. Revenu au prix plein, l'accord est à redonner.
*/
(() => {
  const api = window.ArcadianAPI
  const PLAYER_KEY = 'arcadian.player'
  const LOST_KEY = 'arcadian.player.lost'
  // Achat parti chez Stripe : { id, gold } (solde d'avant, pour que le nombre monte au retour). Par onglet, comme le retour.
  const TRIP_KEY = 'arcadian.achat'
  const PAY_ORIGIN = 'https://checkout.stripe.com'
  const FOLLOW_EVERY_MS = 1500
  const FOLLOW_MAX_MS = 40000
  const LOGIN_URL = '/login.html?google=1&next=/account.html'
  const FROM = 'boutique'
  // NOTE 2026-12 (2.13.1, S102 et S103, captures/ECARTS.md n° 1) : Intl sépare les milliers par une espace fine insécable
  //   (U+202F), presque nulle dans Plus Jakarta Sans : « 1 200 or » se lisait « 1200 or ». On pose l’espace insécable.
  const frNumber = new Intl.NumberFormat('fr-FR')
  const numberFormat = { format: (n) => frNumber.format(n).replace(/\u202f/g, '\u00a0') }
  const $ = (id) => document.getElementById(id)
  const reduced = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  function el(tag, props, children) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue
      if (key === 'text') node.textContent = value
      else node.setAttribute(key, value)
    }
    for (const child of children || []) if (child) node.append(child)
    return node
  }

  function readJson(key) {
    try { return JSON.parse(window.localStorage.getItem(key) || 'null') } catch { return null }
  }
  function writeKey(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, JSON.stringify(value))
    } catch { /* stockage refusé : rien à garder */ }
  }
  function player() {
    const p = readJson(PLAYER_KEY)
    if (!p || typeof p.token !== 'string' || !p.token) return null
    return Number.isFinite(p.exp) && p.exp < Date.now() ? null : p
  }

  // Même appel qu'account-progress.js : un 401 oublie le jeton et le dit, pour que toute la page parle d'une voix.
  async function call(method, path, body) {
    const p = player()
    if (!p) throw Object.assign(new Error('Connecte-toi avec Google.'), { status: 401, data: { reason: 'missing' } })
    let res
    try {
      res = await fetch(api.url(path), {
        method,
        cache: 'no-store',
        headers: Object.assign({ Accept: 'application/json', Authorization: 'Bearer ' + p.token },
          body === undefined ? {} : { 'Content-Type': 'application/json' }),
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw Object.assign(new Error('Serveur injoignable. Vérifie ta connexion puis réessaie.'), { status: 0 })
    }
    let data = null
    try { data = await res.json() } catch { /* réponse sans JSON : hébergeur ou serveur d'avant la boutique */ }
    if (res.ok) return data
    const message = data && typeof data.message === 'string' ? data.message : 'Une erreur est survenue. Réessaie dans un instant.'
    if (res.status === 401) {
      window.ArcadianAPI?.holdAccount?.()
      writeKey(PLAYER_KEY, null)
      writeKey(LOST_KEY, { reason: (data && data.reason) || 'unknown', message, at: Date.now() })
    }
    throw Object.assign(new Error(message), { status: res.status, code: data && data.error, data })
  }

  // Clé d'idempotence : 32 caractères hexadécimaux tirés au hasard, assez pour ne jamais en croiser une autre.
  function newIdem() {
    const bytes = new Uint8Array(16)
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') window.crypto.getRandomValues(bytes)
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  }

  let currency = 'EUR'
  let moneyFormat = null
  function price(cents) {
    if (!moneyFormat) moneyFormat = new Intl.NumberFormat('fr-FR', { style: 'currency', currency })
    return moneyFormat.format(cents / 100)
  }
  const priceOrFree = (cents) => (cents === 0 ? 'Gratuit' : price(cents))
  const goldText = (n) => numberFormat.format(n) + ' or'

  /*
   * Illustrations des packs : un dessin par pack, de la poignée de pièces au trésor, pour que la taille se lise avant le
   * chiffre (demande du 2026-12-19 : des visuels parlants). NOTE 2026-12 (S102) : vectoriel plat, jamais de pixel art ;
   * l'or garde les couleurs fixes de la pièce du site (account-progress.js, coinSvg), les gemmes prennent le rose et le
   * cyan de la salle par leurs classes (compte-or.css). Textes constants : posés par innerHTML sans risque.
   */
  const G = { dark: '#8a5a0c', mid: '#b8862b', body: '#f2c063', inner: '#e2a536', light: '#fbe3a1', shine: '#fff6d8' }
  const WOOD = { dark: '#4a2614', mid: '#6b3a1f', light: '#8c4f2a' }
  const CLOTH = { dark: '#3f2c7a', mid: '#5b3fa8', light: '#7a5cd0' }
  const r1 = (n) => Math.round(n * 10) / 10

  // Pièce de face, même dessin que la pièce du site, posée en (cx, cy) au rayon r.
  function face(cx, cy, r) {
    const s = r / 41
    return '<g transform="translate(' + r1(cx - 50 * s) + ' ' + r1(cy - 50 * s) + ') scale(' + r1(s * 100) / 100 + ')">' +
      '<circle cx="50" cy="55" r="41" fill="' + G.dark + '"/><circle cx="50" cy="50" r="41" fill="' + G.body + '"/>' +
      '<circle cx="50" cy="50" r="38.5" fill="none" stroke="' + G.mid + '" stroke-width="5"/>' +
      '<circle cx="50" cy="50" r="27" fill="' + G.inner + '" stroke="' + G.light + '" stroke-width="3"/>' +
      '<path d="M50 33l4.9 10 11 1.6-8 7.7 1.9 10.9L50 58l-9.8 5.2 1.9-10.9-8-7.7 11-1.6z" fill="' + G.light + '"/></g>'
  }
  // Pièce couchée, vue de biais.
  function flat(cx, cy, rx) {
    const ry = r1(rx * 0.38)
    return '<ellipse cx="' + cx + '" cy="' + r1(cy + 2.6) + '" rx="' + rx + '" ry="' + ry + '" fill="' + G.dark + '"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + G.body + '" stroke="' + G.mid + '" stroke-width="1.2"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r1(rx * 0.6) + '" ry="' + r1(ry * 0.6) + '" fill="' + G.inner + '"/>'
  }
  function stack(cx, baseY, n, rx) {
    let out = ''
    for (let i = 0; i < n; i++) out += flat(cx, baseY - i * 4.2, rx)
    return out
  }
  function spark(x, y, k) {
    const a = r1(6 * k), b = r1(1.6 * k)
    return '<path class="shop-spark" d="M' + x + ' ' + (y - a) + 'L' + (x + b) + ' ' + (y - b) + 'L' + (x + a) + ' ' + y + 'L' + (x + b) + ' ' + (y + b) +
      'L' + x + ' ' + (y + a) + 'L' + (x - b) + ' ' + (y + b) + 'L' + (x - a) + ' ' + y + 'L' + (x - b) + ' ' + (y - b) + 'Z" fill="' + G.shine + '"/>'
  }
  function gem(x, y, s, tone) {
    return '<path class="shop-gem shop-gem--' + tone + '" d="M' + (x - s) + ' ' + y + 'L' + r1(x - s / 2) + ' ' + r1(y - s * 0.7) + 'L' + r1(x + s / 2) + ' ' + r1(y - s * 0.7) +
      'L' + (x + s) + ' ' + y + 'L' + x + ' ' + r1(y + s) + 'Z"/>' +
      '<path d="M' + r1(x - s / 2) + ' ' + r1(y - s * 0.7) + 'L' + x + ' ' + y + 'L' + r1(x + s / 2) + ' ' + r1(y - s * 0.7) + '" fill="none" stroke="' + G.shine + '" stroke-width="1" opacity=".7"/>'
  }
  const shadow = (cx, w) => '<ellipse cx="' + cx + '" cy="82" rx="' + w + '" ry="3.5" fill="#000" opacity=".35"/>'

  const ART = {
    poignee: () => shadow(60, 40) + stack(38, 76, 2, 15) + flat(82, 77, 14) + face(60, 52, 19) + spark(84, 34, 1),
    bourse: () => shadow(60, 46) +
      '<path d="M40 42C22 52 24 80 60 80C96 80 98 52 80 42Z" fill="' + CLOTH.mid + '"/>' +
      '<path d="M40 42C30 52 32 74 50 79C34 74 30 56 40 42Z" fill="' + CLOTH.dark + '" opacity=".6"/>' +
      '<path d="M46 42L74 42L80 28Q60 34 40 28Z" fill="' + CLOTH.light + '"/>' +
      '<rect x="43" y="38" width="34" height="6" rx="3" fill="' + G.inner + '"/>' +
      face(60, 61, 11) + flat(24, 77, 11) + flat(97, 78, 10) + face(101, 63, 8) + spark(88, 26, 0.9),
    coffret: () => shadow(60, 44) +
      '<path d="M30 46L36 24H84L90 46Z" fill="' + WOOD.dark + '"/><path d="M36 24H84L82 29H38Z" fill="' + G.mid + '"/>' +
      flat(48, 45, 10) + flat(66, 44, 11) + face(58, 38, 9) + flat(76, 46, 8) +
      '<rect x="28" y="46" width="64" height="32" rx="4" fill="' + WOOD.mid + '"/>' +
      '<rect x="28" y="46" width="64" height="6" fill="' + WOOD.light + '"/>' +
      '<rect x="38" y="46" width="5" height="32" fill="' + G.mid + '"/><rect x="77" y="46" width="5" height="32" fill="' + G.mid + '"/>' +
      '<rect x="54" y="54" width="12" height="13" rx="2" fill="' + G.body + '"/><circle cx="60" cy="59" r="2" fill="' + WOOD.dark + '"/>' +
      gem(60, 50, 3.5, 'r') + flat(16, 79, 8) + spark(94, 22, 0.9),
    coffre: () => shadow(60, 54) +
      '<path d="M16 42Q16 14 60 14Q104 14 104 42Z" fill="' + WOOD.dark + '"/><path d="M22 40Q24 20 60 20Q96 20 98 40" fill="none" stroke="' + G.mid + '" stroke-width="3"/>' +
      flat(32, 42, 11) + flat(52, 40, 12) + flat(72, 41, 12) + flat(90, 43, 10) + face(44, 33, 9) + face(74, 31, 10) + gem(60, 34, 5, 'c') +
      '<rect x="14" y="42" width="92" height="38" rx="5" fill="' + WOOD.mid + '"/><rect x="14" y="42" width="92" height="7" fill="' + WOOD.light + '"/>' +
      '<rect x="26" y="42" width="6" height="38" fill="' + G.mid + '"/><rect x="88" y="42" width="6" height="38" fill="' + G.mid + '"/>' +
      '<rect x="52" y="52" width="16" height="16" rx="3" fill="' + G.body + '"/><circle cx="60" cy="58" r="2.4" fill="' + WOOD.dark + '"/>' +
      flat(10, 80, 8) + flat(110, 80, 8) + spark(14, 20, 1) + spark(106, 24, 0.8),
    tresor: () => shadow(60, 56) +
      '<path d="M6 80Q22 44 60 30Q98 44 114 80Z" fill="' + G.inner + '"/><path d="M6 80Q22 44 60 30Q40 48 34 80Z" fill="' + G.body + '" opacity=".7"/>' +
      flat(30, 70, 9) + flat(52, 60, 10) + flat(78, 66, 10) + flat(96, 76, 8) + flat(44, 76, 9) + flat(70, 50, 8) +
      face(28, 56, 9) + face(92, 58, 10) + gem(40, 46, 5, 'c') + gem(84, 44, 4.5, 'r') + gem(64, 72, 4, 'c') +
      '<path d="M46 30L48 14L55 22L60 10L65 22L72 14L74 30Z" fill="' + G.body + '" stroke="' + G.mid + '" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<rect x="46" y="28" width="28" height="5" rx="1.5" fill="' + G.mid + '"/>' + gem(60, 24, 3.2, 'r') +
      spark(18, 30, 1.1) + spark(102, 26, 1) + spark(88, 12, 0.7),
  }
  function artFor(id) {
    const draw = Object.prototype.hasOwnProperty.call(ART, id) ? ART[id] : ART.poignee
    const span = el('span', { class: 'shop-art', 'aria-hidden': 'true' })
    span.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 88" focusable="false">' + draw() + '</svg>'
    return span
  }

  // Ce que chaque mode dit avant tout paiement ; un mode inconnu se lit comme la vitrine (rien ne bouge).
  const MODE_NOTE = {
    essai: 'Achat d’essai : aucun argent n’est débité.',
    vitrine: 'Le paiement arrive bientôt : rien n’est débité ni crédité.',
    stripe: 'Paiement sécurisé par Stripe, prix toutes taxes comprises.',
  }
  const FREE_NOTE = 'Rien à payer : ton or arrive tout de suite.'
  const TEST_NOTE = 'Paiement d’essai : aucun argent n’est débité.'
  // Refus du serveur, dits en mots du joueur ; le message du serveur sert pour tout autre code.
  const REFUSALS = {
    SHOP_NOT_OPEN: MODE_NOTE.vitrine,
    SHOP_STRIPE_PENDING: 'Le paiement en ligne n’est pas encore branché : rien n’est débité ni crédité.',
    SHOP_PAY_DOWN: 'Le paiement est injoignable pour l’instant : rien n’est débité. Réessaie dans un instant.',
    GOLD_MAX: 'Ton solde dépasserait le plafond d’or : rien n’a été débité ni crédité.',
    BAD_CODE: 'Ce code n’existe pas.',
    TERMS_REQUIRED: 'Accepte d’abord les conditions de vente. Si la case n’est pas là, recharge la page.',
    BAD_PACK: 'Ce pack n’existe plus. Recharge la page pour voir les packs du moment.',
  }

  // Ce que dit la page au retour du paiement, et tant que le serveur ne l'a pas confirmé.
  const TRIP = {
    leaving: 'Ouverture du paiement…',
    waiting: 'Confirmation du paiement…',
    late: 'Ton paiement est en cours de confirmation, ton or arrive tout seul.',
    lost: 'Ton achat s’affiche dans Historique dès qu’il est confirmé.',
    cancelled: 'Achat annulé, rien n’est débité.',
    failed: 'Le paiement n’a pas abouti, rien n’est débité.',
    refunded: 'Cet achat a été remboursé.',
    expired: 'Reconnecte-toi avec Google pour voir ton achat.',
    unknown: 'Le paiement est injoignable pour l’instant. Réessaie dans un instant.',
    badUrl: 'La page de paiement n’a pas pu s’ouvrir, rien n’est débité. Réessaie dans un instant.',
  }

  const state = { mode: 'vitrine', test: false, packs: [], gold: null, order: null, busy: false, ui: null, unlock: null, ready: null }
  const modeNote = () => (state.mode === 'stripe' && state.test ? TEST_NOTE : MODE_NOTE[state.mode] || MODE_NOTE.vitrine)

  function coinBig() {
    const span = el('span', { class: 'shop__coin', 'aria-hidden': 'true' })
    span.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" focusable="false">' + face(50, 46, 41) + '</svg>'
    return span
  }

  function setStatus(message, kind) {
    const box = state.ui.status
    box.textContent = message || ''
    box.className = 'notice shop__status' + (kind ? ' notice--' + kind : '')
    box.hidden = !message
  }

  // Nouvelles du paiement, au-dessus des packs : au retour, c'est la première chose à lire de la boutique.
  function setTrip(message, kind) {
    const box = state.ui.trip
    box.textContent = message || ''
    box.className = 'notice shop__status' + (kind ? ' notice--' + kind : '')
    box.hidden = !message
  }

  // Le solde en grand ; sans joueur Google, la ligne de connexion à sa place.
  function showWallet() {
    const { wallet } = state.ui
    if (!player()) {
      wallet.replaceChildren(
        el('span', { class: 'shop__login-text', text: 'Connecte-toi avec Google pour voir ton or.' }),
        el('a', { class: 'btn btn--sm btn--b', href: LOGIN_URL, text: 'Se connecter avec Google' }))
      wallet.classList.add('is-login')
      return
    }
    wallet.classList.remove('is-login')
    const known = Number.isInteger(state.gold) && state.gold >= 0
    wallet.replaceChildren(coinBig(), el('span', { class: 'shop__wallet-text' }, [
      el('span', { class: 'shop__wallet-label', text: 'Solde' }),
      el('strong', { class: 'shop__wallet-sum tabular', id: 'shop-gold', text: known ? numberFormat.format(state.gold) : '…' }),
    ]))
  }

  function packCard(pack) {
    const priceText = price(pack.price_cents)
    const choose = el('button', { class: 'btn btn--sm shop-pack__choose' + (pack.best ? ' btn--primary' : ''), type: 'button',
      'aria-label': 'Choisir ' + pack.name + ', ' + goldText(pack.gold) + ' pour ' + priceText, text: 'Choisir' })
    choose.addEventListener('click', () => openOrder(pack, choose))
    return el('li', { class: 'shop-pack' + (pack.best ? ' shop-pack--best' : ''), 'data-pack': pack.id }, [
      pack.best ? el('span', { class: 'shop-pack__best', text: 'Le plus choisi' }) : null,
      artFor(pack.id),
      el('span', { class: 'shop-pack__name', text: pack.name }),
      el('strong', { class: 'shop-pack__gold tabular', text: goldText(pack.gold) }),
      // NOTE 2026-12 (D-421) : plus aucun pack n'annonce d'or offert ; la ligne, vide partout, ne laisserait qu'un trou. Dès
      //   qu'un pack en annonce, toutes la reprennent, pour que les prix restent alignés d'une carte à l'autre.
      state.packs.some((p) => p.bonus > 0)
        ? el('span', { class: 'shop-pack__bonus', text: pack.bonus > 0 ? 'dont ' + numberFormat.format(pack.bonus) + ' offerts' : '' }) : null,
      el('span', { class: 'shop-pack__price tabular', text: priceText }),
      choose,
    ])
  }

  function showPacks() {
    const { packs, banner } = state.ui
    banner.textContent = modeNote()
    banner.className = 'notice shop__mode shop__mode--' + (MODE_NOTE[state.mode] ? state.mode : 'vitrine')
    // Retour de paiement confirmé avant la liste des packs : la confirmation garde sa place, « Fermer » les montrera.
    banner.hidden = packs.hidden
    packs.replaceChildren(...state.packs.map(packCard))
  }

  // Un pack sûr ou rien : un champ manquant ferait afficher un prix faux, mieux vaut ne pas montrer la carte. Un prix nul
  //   n'est juste que rendu avec un code.
  function cleanPack(p, coded) {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string') return null
    if (!Number.isInteger(p.gold) || p.gold <= 0 || !Number.isInteger(p.price_cents) || p.price_cents < (coded ? 0 : 1)) return null
    return { id: p.id, name: p.name, gold: p.gold, bonus: Number.isInteger(p.bonus) && p.bonus > 0 ? p.bonus : 0,
      price_cents: p.price_cents, best: p.best === true }
  }

  /*
   * Écran de commande, à la place des cartes (pas de fenêtre par-dessus : au téléphone, une seule chose à l'écran) :
   * pack, prix TTC, solde avant et après, « Payer ». NOTE 2026-12 (S113, demande du propriétaire) : plus de case de
   * renonciation au délai de rétractation dans les modes vitrine et essai, qui ne prennent aucun argent. NOTE 2026-12
   * (2.14.0, D-396) : en mode stripe, l'accord exprès (Code de la consommation, L221-28 13°) se donne ici, par une case :
   * celle de la page de Stripe suit les réglages du compte, pas ces conditions-ci.
   */
  function row(label, value, extra) {
    return el('div', { class: 'shop-order__row' + (extra ? ' ' + extra : '') }, [el('dt', { text: label }), el('dd', { class: 'tabular', text: value })])
  }

  function termsBox() {
    const input = el('input', { type: 'checkbox', id: 'shop-terms', 'aria-describedby': 'shop-terms-error' })
    const error = el('p', { class: 'shop-order__error', id: 'shop-terms-error', role: 'alert', hidden: 'hidden' })
    input.addEventListener('change', () => { if (input.checked) sayField(input, error, '') })
    const waiver = el('span', { text: ' Je demande la livraison immédiate de l’or et je renonce à mon droit de rétractation de 14 jours.' })
    const text = el('span', {}, ['J’accepte les ', el('a', { href: '/legal.html#vente', target: '_blank', rel: 'noopener', text: 'conditions de vente' }), '.', waiver])
    // Pas de rétractation sans achat. Dans l'autre sens, la case se vide : la renonciation n'a pas été lue quand elle a été cochée.
    const setFree = (free) => {
      if (!free && waiver.hidden) input.checked = false
      waiver.hidden = free
    }
    return { input, error, setFree, node: el('div', { class: 'shop-order__terms' }, [el('label', { class: 'shop-order__check', for: 'shop-terms' }, [input, text]), error]) }
  }

  function sayField(input, box, message) {
    box.textContent = message
    box.hidden = !message
    if (message) input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
  }

  // Champ « Code », replié : la boutique n'en promet aucun. onPrice(centimes) dit le prix à montrer.
  function codeBox(pack, onPrice) {
    const input = el('input', { class: 'input', id: 'shop-code', type: 'text', maxlength: '24', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-describedby': 'shop-code-said' })
    const use = el('button', { class: 'btn btn--sm', type: 'button', text: 'Appliquer' })
    const said = el('p', { class: 'shop-order__error', id: 'shop-code-said', role: 'status', hidden: 'hidden' })
    const node = el('details', { class: 'shop-order__code' }, [el('summary', { text: 'Code' }),
      el('label', { class: 'sr-only', for: 'shop-code', text: 'Code de réduction' }),
      el('div', { class: 'shop-order__code-row' }, [input, use]), said])
    const word = () => input.value.replace(/\s+/g, '').toUpperCase()
    const tell = (message, ok) => { sayField(input, said, message); said.classList.toggle('is-ok', Boolean(ok)); if (ok) input.removeAttribute('aria-invalid') }
    const box = { node, word, busy: false }
    // Rend vrai si le prix montré est celui du code saisi.
    box.apply = async () => {
      const order = state.order
      const code = word()
      if (box.busy || !order || order.left) return false
      if (code === order.code) return true
      box.busy = true
      use.disabled = true
      try {
        const cleaned = code ? await api.get('/shop/packs?code=' + encodeURIComponent(code)) : null
        const priced = code ? cleanPack((cleaned.packs || []).find((p) => p && p.id === pack.id), true) : pack
        if (state.order !== order) return false
        if (!priced || (code && !cleaned.code)) throw Object.assign(new Error('Ce code n’a pas pu être vérifié. Réessaie.'), { status: 200 })
        Object.assign(order, { code, idem: newIdem(), cents: priced.price_cents })
        onPrice(priced.price_cents)
        tell(!code ? '' : 'Code ' + code + ' appliqué : ' + (priced.price_cents === 0 ? 'c’est gratuit.' : '−' + numberFormat.format(cleaned.code.off) + ' %.'), Boolean(code))
        return true
      } catch (err) {
        if (state.order !== order) return false
        const bad = (err.data && err.data.error) === 'BAD_CODE'
        // Le prix plein revient : un ancien code resté compté sous un code refusé tromperait.
        Object.assign(order, { code: '', idem: newIdem(), cents: pack.price_cents })
        onPrice(pack.price_cents)
        tell(bad ? REFUSALS.BAD_CODE : err.message)
        node.open = true
        return false
      } finally {
        box.busy = false
        use.disabled = false
      }
    }
    box.lock = () => { input.disabled = true; use.disabled = true }
    use.addEventListener('click', () => { box.apply() })
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); box.apply() } })
    return box
  }

  // 2.14.0 (D-401, PROTOCOL §88) : l'or acheté demande une identité vérifiée ; un compte à mot de passe garde ce qu'il gagne.
  const named = () => Boolean(window.ArcadianProgress && window.ArcadianProgress.signIn && window.ArcadianProgress.signIn() === 'compte')

  function openOrder(pack, opener) {
    state.order = { pack, idem: newIdem(), opener, code: '', cents: pack.price_cents }
    const { order } = state.ui
    const priceText = price(pack.price_cents)
    const known = Number.isInteger(state.gold)
    const title = el('h3', { class: 'shop-order__title', id: 'shop-order-title', tabindex: '-1', text: 'Commande' })
    const recap = el('div', { class: 'shop-order__pack' }, [artFor(pack.id), el('span', { class: 'shop-order__pack-text' }, [
      el('strong', { class: 'shop-order__pack-name', text: pack.name }),
      el('span', { class: 'shop-order__pack-gold tabular', text: goldText(pack.gold) + (pack.bonus ? ', dont ' + numberFormat.format(pack.bonus) + ' offerts' : '') }),
    ])])
    const facts = el('dl', { class: 'shop-order__facts' }, [
      row('Prix TTC', priceText, 'is-price'),
      row('Solde avant', known ? goldText(state.gold) : '…'),
      row('Solde après', known ? goldText(state.gold + pack.gold) : '…', 'is-after'),
    ])
    const note = el('p', { class: 'notice shop-order__note', role: 'status', hidden: 'hidden' })
    const back = el('button', { class: 'btn btn--sm shop-order__back', type: 'button', text: 'Retour' })
    back.addEventListener('click', closeOrder)
    const mode = el('p', { class: 'notice shop-order__mode', text: modeNote() })
    const parts = [title, recap, facts, mode]
    if (player()) {
      const pay = el('button', { class: 'btn btn--primary shop-order__pay', type: 'button', text: 'Payer ' + priceText })
      let terms = null
      let code = null
      if (state.mode === 'stripe') {
        code = codeBox(pack, (cents) => {
          const now = priceOrFree(cents)
          pay.textContent = cents === 0 ? 'Recevoir mon or' : 'Payer ' + now
          mode.textContent = cents === 0 ? FREE_NOTE : modeNote()
          terms.setFree(cents === 0)
          facts.querySelector('dd').replaceChildren(...(cents < pack.price_cents ? [el('s', { class: 'shop-order__was', text: priceText }), ' '] : []), now)
        })
        terms = termsBox()
        parts.push(code.node, terms.node)
      }
      pay.addEventListener('click', () => submit({ pay, note, back, terms, code }))
      parts.push(note, el('div', { class: 'shop-order__actions' }, [back, pay]))
    } else {
      parts.push(el('p', { class: 'shop-order__login', text: 'La boutique demande un compte Google.' }),
        el('div', { class: 'shop-order__actions' }, [back, el('a', { class: 'btn btn--primary', href: LOGIN_URL, text: 'Se connecter avec Google' })]))
    }
    order.replaceChildren(...parts)
    state.ui.packs.hidden = true
    state.ui.banner.hidden = true
    state.ui.done.hidden = true
    order.hidden = false
    setStatus('')
    setTrip('')
    title.focus()
  }

  function closeOrder() {
    if (state.busy) return
    const opener = state.order && state.order.opener
    state.order = null
    state.ui.order.hidden = true
    state.ui.order.replaceChildren()
    state.ui.done.hidden = true
    state.ui.packs.hidden = false
    state.ui.banner.hidden = false
    const again = opener && opener.isConnected ? opener : state.ui.packs.querySelector('.shop-pack__choose')
    if (again) again.focus()
  }

  function say(note, message, kind) {
    note.textContent = message
    note.className = 'notice shop-order__note' + (kind ? ' notice--' + kind : '')
    note.hidden = !message
  }

  async function submit({ pay, note, back, terms, code }) {
    if (state.busy || !state.order) return
    if (terms && !terms.input.checked) {
      sayField(terms.input, terms.error, state.order.cents === 0 ? 'Coche cette case pour recevoir ton or.' : 'Coche cette case pour payer.')
      terms.input.focus()
      return
    }
    // Code tapé mais pas appliqué : le prix change sous les yeux du joueur, qui confirme par un second appui.
    if (code && !state.order.left && code.word() !== state.order.code) {
      if (await code.apply()) {
        const { cents } = state.order
        say(note, cents === 0 ? 'C’est gratuit. Appuie encore pour recevoir ton or.' : 'Prix mis à jour : ' + price(cents) + '. Appuie encore pour payer.')
      }
      return
    }
    const { pack, idem } = state.order
    const body = { pack: pack.id, idem }
    if (terms) body.terms = true
    if (state.order.code) body.code = state.order.code
    state.busy = true
    pay.disabled = true
    back.disabled = true
    pay.setAttribute('aria-busy', 'true')
    // Rend l'écran de commande à la main : refus, ou retour arrière du navigateur depuis la page de paiement.
    const unlock = () => {
      state.busy = false
      state.unlock = null
      pay.removeAttribute('aria-busy')
      back.disabled = false
    }
    say(note, state.order.cents === 0 ? 'Envoi de ton or…' : state.mode === 'stripe' ? TRIP.leaving : 'Paiement en cours…')
    try {
      // Le serveur gratuit peut dormir : on le réveille avant d'écrire, une écriture ne se rejoue pas toute seule.
      try { await api.wake() } catch { /* injoignable : l'appel qui suit le dira */ }
      const data = await call('POST', '/shop/checkout', body)
      const purchase = (data && data.purchase) || {}
      // Gratuit (D-429) : déjà crédité, solde dans la réponse ; aucun paiement à ouvrir ni à suivre.
      const free = purchase.status === 'paid' && purchase.price_cents === 0 && Number.isInteger(data.gold)
      if (purchase.mode === 'stripe' && !free) {
        // Même clé rejouée après un paiement (bouton Précédent) : plus d'adresse. Le serveur dit où en est l'achat, et la
        //   page n'annonce jamais « rien n'est débité » ni n'ouvre une seconde commande tant qu'il ne l'a pas classé sans suite.
        if (!data.url && purchase.status !== 'failed') {
          writeTrip({ id: purchase.id, gold: state.gold })
          unlock()
          closeOrder()
          await follow({ id: purchase.id, gold: state.gold })
          return
        }
        if (!isPayUrl(data.url)) {
          unlock()
          pay.disabled = false
          // Commande morte (session expirée ou adresse refusée) : jamais partie, donc une clé neuve ne peut rien doubler.
          if (state.order) Object.assign(state.order, { idem: newIdem(), left: false })
          say(note, TRIP.badUrl, 'error')
          return
        }
        writeTrip({ id: purchase.id, gold: state.gold })
        // La commande garde sa clé : revenu par le bouton Précédent, « Payer » rouvre la même page de paiement.
        if (state.order) state.order.left = true
        if (code) code.lock()
        state.unlock = () => { unlock(); pay.disabled = false; say(note, '') }
        window.location.assign(data.url)
        return
      }
      state.busy = false
      showDone(data, pack)
    } catch (err) {
      unlock()
      const code = err.code || ''
      // Le serveur a classé cette commande sans suite, sans adresse de paiement : la relance en ouvre une autre. Partie
      //   payer une première fois, elle garde sa clé : une commande neuve pourrait faire payer deux fois.
      const left = Boolean(state.order && state.order.left)
      if ((code === 'SHOP_PAY_DOWN' || code === 'SHOP_ORDER_CLOSED') && state.order && !left) state.order.idem = newIdem()
      if (code === 'SHOP_PAY_DOWN' && left) { say(note, TRIP.unknown, 'error'); pay.disabled = false; return }
      if (err.status === 401) { say(note, err.message, 'error'); showWallet(); return }
      if (code === 'SHOP_NOT_OPEN' || code === 'SHOP_STRIPE_PENDING') { say(note, REFUSALS[code]); return }
      // Envoi perdu : même clé à la relance, donc jamais deux crédits pour cette commande.
      const retry = code !== 'SHOP_PAY_DOWN' && (err.status === 0 || err.status >= 500) ? ' Tu peux réessayer : cette commande ne sera comptée qu’une fois.' : ''
      say(note, (REFUSALS[code] || err.message) + retry, 'error')
      pay.disabled = false
    }
  }

  // L'adresse vient du serveur, mais un paiement ne se confie qu'à Stripe : origine exacte, jamais un simple début de texte
  //   (« https://checkout.stripe.com.exemple » ou « https://checkout.stripe.com@exemple » passeraient).
  function isPayUrl(url) {
    if (typeof url !== 'string') return false
    try {
      const u = new URL(url)
      return u.origin === PAY_ORIGIN && !u.username && !u.password
    } catch { return false }
  }

  function writeTrip(trip) {
    try {
      if (trip) window.sessionStorage.setItem(TRIP_KEY, JSON.stringify(trip))
      else window.sessionStorage.removeItem(TRIP_KEY)
    } catch { /* stockage refusé : au retour, l'historique fait foi */ }
  }
  function readTrip() {
    try {
      const t = JSON.parse(window.sessionStorage.getItem(TRIP_KEY) || 'null')
      return t && /^[\w-]{1,64}$/.test(String(t.id)) ? t : null
    } catch { return null }
  }

  // « merci », « annule » ou rien ; l'adresse est nettoyée aussitôt, pour qu'un rechargement ne rejoue pas le retour.
  function takeReturn() {
    const url = new URL(window.location.href)
    const back = url.searchParams.get('achat')
    if (back === null) return ''
    url.searchParams.delete('achat')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    return back === 'merci' || back === 'annule' ? back : ''
  }

  const sleep = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms) })
  const readPurchase = (id) => call('GET', '/shop/purchases/' + encodeURIComponent(id))

  /*
   * Suit un achat jusqu'à ce que le serveur le dise réglé. Une lecture ratée (serveur qui se réveille, débit) se retente :
   * seuls un jeton refusé et un achat inconnu arrêtent tout de suite. L'achat reste gardé tant qu'il n'est pas réglé, pour
   * qu'un simple rechargement le retrouve (reprise d'une seule lecture, sans rien afficher s'il attend encore).
   */
  async function follow(trip, once) {
    if (!once) setTrip(TRIP.waiting)
    const until = Date.now() + FOLLOW_MAX_MS
    for (;;) {
      let data = null
      try {
        data = await readPurchase(trip.id)
      } catch (err) {
        if (err.status === 401) { showWallet(); if (!once) setTrip(TRIP.expired, 'error'); return }
        if (err.status === 404) { writeTrip(null); if (!once) { setTrip(TRIP.lost); refreshHistory() } return }
      }
      const purchase = (data && data.purchase) || {}
      if (purchase.status === 'paid') {
        // Les packs portent `test` : confirmé avant leur arrivée, un paiement d'essai passerait pour un vrai.
        await state.ready
        writeTrip(null)
        setTrip('')
        // Le solde d'avant le départ d'abord, pour que le nombre monte sous les yeux du joueur.
        if (state.gold === null && Number.isInteger(trip.gold)) setGold(trip.gold, 'serveur')
        // Une autre commande ouverte entre-temps garde l'écran : la nouvelle se lit au-dessus.
        if (state.order) {
          setTrip('Paiement reçu. ' + goldText(purchase.gold) + ' ajoutés.', 'ok')
          if (Number.isInteger(data.gold)) setGold(data.gold, FROM)
        } else showDone(data, null)
        return
      }
      if (purchase.status && purchase.status !== 'pending') {
        writeTrip(null)
        if (Number.isInteger(data.gold)) setGold(data.gold, 'serveur')
        if (!once) setTrip(purchase.status === 'failed' ? TRIP.failed : TRIP.refunded)
        refreshHistory()
        return
      }
      if (data && Number.isInteger(data.gold) && state.gold === null) setGold(data.gold, 'serveur')
      if (once) return
      if (Date.now() >= until) { setTrip(TRIP.late); refreshHistory(); return }
      await sleep(FOLLOW_EVERY_MS)
    }
  }

  // Autre onglet, ou stockage refusé : l'achat se retrouve dans la liste du serveur, s'il date de moins d'une heure.
  async function lastTrip() {
    const data = await call('GET', '/shop/history')
    const row = (Array.isArray(data && data.purchases) ? data.purchases : []).find((p) => p && p.mode === 'stripe' && p.price_cents !== 0)
    return row && Date.now() - Date.parse(row.at) < 3600000 ? { id: row.id, gold: null } : null
  }

  async function comeBack(back) {
    let trip = readTrip()
    if (back === 'annule') { writeTrip(null); setTrip(TRIP.cancelled); return }
    if (!player()) { if (back) setTrip(TRIP.expired, 'error'); return }
    if (!back) { if (trip) await follow(trip, true); return }
    setTrip(TRIP.waiting)
    try { await api.wake() } catch { /* injoignable : la lecture se retente */ }
    if (!trip) { try { trip = await lastTrip() } catch { /* l'historique fera foi */ } }
    if (trip) await follow(trip)
    else { setTrip(TRIP.lost); refreshHistory() }
  }

  // Page rendue telle quelle par le bouton Précédent (cache du navigateur) : sans cela, « Payer » resterait bloqué.
  window.addEventListener('pageshow', (e) => { if (e.persisted && state.unlock) state.unlock() })

  // compte-envoi.js relit l'historique à chaque solde annoncé par la boutique.
  function refreshHistory() {
    if (Number.isInteger(state.gold)) document.dispatchEvent(new CustomEvent('arcadian:gold', { detail: { gold: state.gold, from: FROM } }))
  }

  // Le nombre monte de l'ancien solde au nouveau, sobrement ; d'un coup sous prefers-reduced-motion.
  function countUp(node, from, to) {
    if (!node) return
    if (reduced() || !Number.isInteger(from) || from === to || typeof window.requestAnimationFrame !== 'function') {
      node.textContent = numberFormat.format(to)
      return
    }
    const t0 = performance.now()
    // NOTE 2026-12 (2.13.1, BILAN-OR.md, revue justesse n° 7) : la zone du solde est aria-live ; occupée pendant la
    //   montée, elle n'annonce que le nombre final, jamais les nombres de passage.
    const live = (node.closest && node.closest('[aria-live]')) || node
    live.setAttribute('aria-busy', 'true')
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 700)
      node.textContent = numberFormat.format(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) window.requestAnimationFrame(step)
      else live.setAttribute('aria-busy', 'false')
    }
    window.requestAnimationFrame(step)
  }

  function setGold(gold, from) {
    if (!Number.isInteger(gold) || gold < 0) return
    const before = state.gold
    state.gold = gold
    if (!$('shop-gold')) showWallet()
    countUp($('shop-gold'), before, gold)
    // NOTE 2026-12 (2.13.1, S102, captures/ECARTS.md n° 4) : une commande ouverte avant que le solde soit lu gardait « … »
    //   en solde avant et après, même une fois le solde arrivé ; elle suit désormais tout solde reçu, du serveur ou de la page.
    if (state.order && !state.busy && state.ui) {
      const dd = state.ui.order.querySelectorAll('.shop-order__row dd')
      if (dd.length >= 3) {
        dd[1].textContent = goldText(gold)
        dd[2].textContent = goldText(gold + state.order.pack.gold)
      }
    }
    // NOTE 2026-12 (2.13.1, compte-or/ECARTS.md n° 1) : la carte « Crédité » restée ouverte gardait le solde de l'achat
    //   (1 210) après un envoi d'or, quand la carte du haut disait 1 160 ; elle suit désormais tout solde reçu.
    const doneSum = state.ui && !state.ui.done.hidden && state.ui.done.querySelector('.shop-done__sum')
    if (doneSum) doneSum.textContent = 'Solde : ' + goldText(gold)
    if (from === FROM) document.dispatchEvent(new CustomEvent('arcadian:gold', { detail: { gold, from: FROM } }))
  }

  function showDone(data, pack) {
    const purchase = (data && data.purchase) || {}
    const credited = Number.isInteger(purchase.gold) ? purchase.gold : pack ? pack.gold : 0
    const paid = purchase.mode === 'stripe'
    const free = paid && purchase.price_cents === 0
    const known = Number.isInteger(data && data.gold)
    state.order = null
    const title = el('h3', { class: 'shop-done__title', tabindex: '-1', text: free ? 'C’est à toi.' : paid ? 'Paiement reçu.' : 'Crédité' })
    const close = el('button', { class: 'btn btn--sm btn--b', type: 'button', text: 'Fermer' })
    close.addEventListener('click', closeOrder)
    state.ui.done.replaceChildren(
      el('span', { class: 'shop-done__burst' }, [coinBig()]),
      el('div', { class: 'shop-done__text' }, [
        title,
        el('p', { class: 'shop-done__gain tabular', text: paid ? goldText(credited) + ' ajoutés.' : '+' + goldText(credited) }),
        known ? el('p', { class: 'shop-done__sum tabular', text: 'Solde : ' + goldText(data.gold) }) : null,
        paid && !free && state.test ? el('p', { class: 'muted shop-done__note', text: TEST_NOTE }) : null,
        purchase.mode === 'essai' || (!paid && state.mode === 'essai') ? el('p', { class: 'muted shop-done__note', text: MODE_NOTE.essai }) : null,
        close,
      ]))
    state.ui.order.hidden = true
    state.ui.order.replaceChildren()
    state.ui.packs.hidden = true
    state.ui.banner.hidden = true
    state.ui.done.hidden = false
    title.focus()
    if (known) setGold(data.gold, FROM)
  }

  async function loadGold() {
    const data = await call('GET', '/players/me/progress')
    if (data && Number.isInteger(data.gold)) setGold(data.gold, 'serveur')
  }

  async function loadPacks() {
    const data = await api.get('/shop/packs')
    if (data && typeof data.currency === 'string' && /^[A-Z]{3}$/.test(data.currency)) { currency = data.currency; moneyFormat = null }
    state.mode = data && typeof data.mode === 'string' ? data.mode : 'vitrine'
    // Clé de test posée en production : la page le dit, personne ne doit croire avoir payé (contrat §2).
    state.test = Boolean(data && data.test === true)
    state.packs = (Array.isArray(data && data.packs) ? data.packs : []).map(cleanPack).filter(Boolean)
    if (!state.packs.length) throw Object.assign(new Error('La boutique n’a aucun pack à montrer pour l’instant.'), { status: 200 })
    showPacks()
  }

  // Le squelette de la section, posé une fois dans #shop-body (balisage d'account.html : branchement-site-boutique.md).
  function mount(body) {
    const ui = {
      wallet: el('div', { class: 'shop__wallet', 'aria-live': 'polite' }),
      trip: el('p', { class: 'notice shop__status', role: 'status', hidden: 'hidden' }),
      banner: el('p', { class: 'notice shop__mode', hidden: 'hidden' }),
      packs: el('ul', { class: 'shop__packs', 'aria-label': 'Packs d’or' }),
      order: el('div', { class: 'shop-order', role: 'group', 'aria-labelledby': 'shop-order-title', hidden: 'hidden' }),
      done: el('div', { class: 'shop-done', hidden: 'hidden' }),
      status: el('p', { class: 'notice shop__status', role: 'status', hidden: 'hidden' }),
    }
    // Échap ramène aux cartes depuis l'écran de commande ou la confirmation, comme le bouton Retour.
    for (const panel of [ui.order, ui.done]) {
      panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeOrder() } })
    }
    body.replaceChildren(ui.wallet, ui.trip, ui.banner, ui.packs, ui.order, ui.done, ui.status)
    state.ui = ui
  }

  // Le solde a changé ailleurs sur la page (envoi d'or) : la carte et la commande ouverte suivent.
  document.addEventListener('arcadian:gold', (e) => {
    const d = e && e.detail
    if (!state.ui || !d || d.from === FROM || !Number.isInteger(d.gold)) return
    setGold(d.gold, d.from || 'page')
  })

  async function start() {
    const body = $('shop-body')
    if (!body || !api) return
    const back = takeReturn()
    mount(body)
    if (named()) return setStatus('L’or s’achète avec un compte Google. Celui que tu trouves en jouant reste à toi.')
    showWallet()
    const section = $('shop')
    if (back && section && typeof section.scrollIntoView === 'function') section.scrollIntoView()
    const packs = loadPacks()
    state.ready = packs.catch(() => { /* dit plus bas : la confirmation s'affiche quand même */ })
    const returned = comeBack(back).catch(() => { /* une nouvelle de paiement ne bloque jamais la boutique */ })
    try {
      await packs
    } catch (err) {
      const retry = el('button', { class: 'btn btn--sm', type: 'button', text: 'Réessayer' })
      retry.addEventListener('click', () => { setStatus(''); retry.remove(); start() })
      setStatus(err.status === 404 ? 'La boutique n’est pas encore ouverte sur ce serveur.' : err.message, 'error')
      state.ui.status.after(retry)
      return
    }
    if (!player()) return
    // Le suivi d'un achat rend déjà le solde : une lecture partie avant le crédit et arrivée après le ferait redescendre.
    await returned
    if (back && state.gold !== null) return
    try {
      await loadGold()
    } catch (err) {
      if (err.status === 401) showWallet()
      else setStatus(err.message, 'error')
    }
  }

  window.ArcadianShop = { refresh: start }
  start()
})()
