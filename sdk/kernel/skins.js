/*
 * Rôle : bibliothèque des Skins d'Arcadian : liste, rangs, prix, couleurs et dessins, communs à tous les jeux plats.
 * Contrat : PROTOCOL.md §87, SPEC.md §62 (U9 à U12). globalThis.ArcadianSkins, aussi require() sous Node :
 *   LIST [{ id, label, tier, price, ref, haut, ventre, tilt }] dans l'ordre du rang (LIST[0] gratuit ; ref : couleur de
 *   référence, 0 à 9), TIERS (quatre étages de six) ; SCENE { joueurs, ia } : qui figure un joueur ou une IA dans un visuel ;
 *   COLORS [{ id, label, a, b }] (b null : couleur unie), SAFE et SAFE_NAMES (mêmes places, « Couleurs contrastées ») ;
 *   paire = couleur × STRIDE + rang (0 à PAIRS - 1) : pair, colorOf, shapeOf, valid ; find(id), indexOf(id), free(rang) ;
 *   draw(g, a, x, y, u, color, o) : (x, y) centre de la case, u son côté ; pieds à + 0,42 u, sommet à - 0,64 u, ± 0,55 u.
 *   o = { place (rang), colorB, dir (0 droite, 1 gauche, 2 face, 3 dos), walk (phase des pas), robot, crown (true, 'rim'),
 *   soot, ghost, seed, pose ('joie', 'triste') } ; absent = faux.
 * Invariants : dessin déterministe, qui ne lit que a.t, a.motion et ses arguments ; g seul, ni Path2D ni dégradé natif
 *   (écran, téléphone, miroir et PNG identiques) ; 60 appels à g au plus par Skin en grand, 25 sur le terrain et en petit.
 * Les dessins viennent de sdk/kernel/skins/<id>.js, collés ci-dessous par scripts/make-skins.js : ne jamais éditer à la
 *   main entre les deux marques.
 */
;(function (root) {
  'use strict'
  const Math = root.Math, Object = root.Object, Number = root.Number, String = root.String, parseInt = root.parseInt
  const P = Math.PI, abs = Math.abs, max = Math.max, min = Math.min, floor = Math.floor, sin = Math.sin, cos = Math.cos

  // Quatre étages de six, une rangée chacun dans la grille 6 × 4 : ils disent où en est un joueur, et quel Skin porte une IA.
  const TIERS = ['Mignon', 'Futé', 'Féroce', 'Légende']
  // [id, nom, étage, prix en or, couleur de référence]. NOTE 2026-12 (E52) : prix par paires proches, puis un écart (demande du propriétaire).
  // NOTE 2026-12-24 (D-423) : la couleur de référence est celle d'un Skin que personne n'a choisi (illustration, page du
  //   site, option) : le même personnage ne change pas de couleur d'un visuel à l'autre.
  // NOTE 2026-12-25 (D-463) : c'est aussi la couleur par défaut du Skin chez un joueur, qui en garde une par Skin. Choisie à
  //   l'œil sur la planche des 24 dans les dix : l'or, le feu et la glace d'un personnage ressortent sur elle ; deux voisins de
  //   la grille 6 × 4 n'ont jamais la même, les dix servent, et les huit de SCENE.joueurs restent toutes différentes.
  // NOTE 2026-12-24 (E53) : vingt-quatre et non vingt et un, un seul possédé au départ (demande du propriétaire).
  const LIST = [
    ['bobine', 'Bobine', 0, 0, 0], ['crapouille', 'Crapouille', 0, 50, 9], ['cepe', 'Cèpe', 0, 80, 1], ['piaf', 'Piaf', 0, 150, 2],
    ['gambette', 'Gambette', 0, 180, 5], ['tournicot', 'Tournicot', 0, 350, 8],
    ['nimbus', 'Nimbus', 1, 400, 7], ['piquant', 'Piquant', 1, 650, 0], ['boulon', 'Boulon', 1, 700, 3], ['fusee', 'Fusée', 1, 1200, 6],
    ['caboche', 'Caboche', 1, 1900, 2], ['pincor', 'Pincor', 1, 2100, 4],
    ['noctule', 'Noctule', 2, 3500, 5], ['encrine', 'Encrine', 2, 4000, 6], ['braisille', 'Braisille', 2, 5500, 8], ['rasoir', 'Rasoir', 2, 6000, 7],
    ['ombrage', 'Ombrage', 2, 10000, 4], ['cornac', 'Cornac', 2, 15000, 9],
    ['givrelame', 'Givrelame', 3, 17000, 7], ['faucheval', 'Faucheval', 3, 28000, 5], ['najar', 'Najar', 3, 32000, 0],
    ['minerval', 'Minerval', 3, 45000, 2], ['solaris', 'Solaris', 3, 60000, 6], ['drakkaron', 'Drakkaron', 3, 100000, 4]
  ].map((q) => ({ id: q[0], label: q[1], tier: q[2], price: q[3], ref: q[4], haut: -0.42, ventre: 0.16, tilt: 0.06 }))

  /*
   * Six couleurs unies, quatre dégradés. a dit qui est qui (bombes, bandeau, pseudo) et reste en haut du dégradé, sur la tête.
   * NOTE 2026-12 (mesuré par ArcadianKernel.CVD) : ΔE2000 de 10,9 au moins entre deux a, les dix comprises, à l'œil normal
   * et sous les trois daltonismes (seuil 10) ; contraste 3 au moins sur le fond et sur le panneau de Boom Royal.
   */
  const COLORS = [
    ['menthe', 'Menthe', '#1dd7a8', null], ['dragee', 'Dragée', '#e79fc7', null], ['azur', 'Azur', '#007fff', null],
    ['citron', 'Citron', '#fff164', null], ['cerise', 'Cerise', '#e63d33', null], ['lilas', 'Lilas', '#b6a3ff', null],
    ['aurore', 'Aurore', '#cc47ac', '#ffb36b'], ['lagune', 'Lagune', '#afe9ff', '#2d86e0'],
    ['braise', 'Braise', '#f08d0e', '#cf2f50'], ['jungle', 'Jungle', '#8ebc6c', '#0f7f86']
  ].map((q) => Object.freeze({ id: q[0], label: q[1], a: q[2], b: q[3] }))
  // Les huit d'Okabe et Ito (SAFE_PLAYER_COLORS du noyau, mêmes places), et deux à ΔE2000 de 16 de toutes les autres.
  const SAFE = ['#f0e442', '#0072b2', '#d55e00', '#56b4e9', '#cc79a7', '#009e73', '#f0f0f0', '#e69f00', '#786070', '#b0d8a0']
  const SAFE_NAMES = ['Jaune', 'Bleu', 'Vermillon', 'Ciel', 'Mauve', 'Vert', 'Blanc', 'Orange', 'Taupe', 'Tilleul']

  // STRIDE 32 et non 24 : la place de huit Skins de plus sans changer une paire déjà enregistrée.
  const STRIDE = 32, PAIRS = COLORS.length * STRIDE
  const pair = (c, s) => c * STRIDE + s
  const colorOf = (p) => floor(p / STRIDE)
  const shapeOf = (p) => p % STRIDE
  const valid = (p) => Number.isInteger(p) && p >= 0 && p < PAIRS && shapeOf(p) < LIST.length
  const indexOf = (id) => LIST.findIndex((q) => q.id === id)
  const find = (id) => LIST[indexOf(id)] || null
  const free = (s) => s === 0
  /*
   * NOTE 2026-12-24 (D-423) : distribution des visuels du site et du SDK. Un rôle, un Skin, partout : « toi » (joueur, hôte)
   * est Bobine, le Skin que tout le monde a ; les suivants entrent dans l'ordre, huit couleurs de référence différentes ;
   * une IA est Boulon, le robot, avec sa pastille ou l'étiquette « IA ». Lue par scripts/make-visuels.js ; filter-art.js en
   * porte une copie (une page du site ne charge pas cette bibliothèque), comparée par test-skins-ecran.js.
   */
  const SCENE = Object.freeze({ joueurs: Object.freeze(['bobine', 'cepe', 'piaf', 'crapouille', 'fusee', 'gambette', 'tournicot', 'pincor']), ia: 'boulon' })

  // ===== Couleurs =====
  const N = '#151a33', W = '#ffffff', SUIE = '#3a3d4f', OMBRE = '#171c3a', FER = '#9aa7b8', OR = '#f6cb53', ALERTE = '#ff4d5e'
  // Matières communes, en couleurs fixes : elles ne suivent pas la couleur du joueur. En suie, elles s'éteignent.
  const MATIERES = { or: OR, feu: '#f57d39', feu2: '#fae4a8', glace: '#a9def5', os: '#f4f1ff', fer: FER, pierre: '#8a8fa8', rouge: ALERTE }

  function rgb(hex) {
    const s = String(hex), n = parseInt(s.slice(1, 7), 16)
    return s.charAt(0) === '#' && n === n ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 255, 255]
  }
  function mix(c1, c2, t) {
    const p = rgb(c1), q = rgb(c2)
    let out = '#'
    for (let k = 0; k < 3; k++) {
      const v = max(0, min(255, Math.round(p[k] + (q[k] - p[k]) * t)))
      out += (v < 16 ? '0' : '') + v.toString(16)
    }
    return out
  }
  // Teintes d'un Skin, gardées : les mêmes huit joueurs se redessinent à chaque image. Fonction pure de sa clé : la mémoire
  // ne change jamais un dessin. BANDES : tons du dégradé par niveau de détail.
  const BANDES = [2, 3, 5]
  let teintes = Object.create(null), gardees = 0
  function teinte(color, colorB, etat) {
    const key = color + colorB + etat
    if (teintes[key]) return teintes[key]
    if (gardees >= 256) { teintes = Object.create(null); gardees = 0 }
    const pale = (h) => (etat === 's' ? SUIE : etat === 'g' ? mix(h, W, 0.45) : h)
    const c = pale(color), c2 = etat !== 's' && colorB ? pale(colorB) : null, mid = c2 ? mix(c, c2, 0.4) : c
    const T = { c, c2: c2 || c, e: mix(mid, N, 0.6), lt: mix(mid, W, 0.45), dk: mix(mid, N, 0.45), tons: null }
    if (c2) T.tons = BANDES.map((n) => { const l = []; for (let i = 0; i < n; i++) l.push(mix(c, c2, i / (n - 1))); return l })
    for (const m in MATIERES) T[m] = etat === 's' ? mix(MATIERES[m], SUIE, 0.6) : MATIERES[m]
    gardees++
    return (teintes[key] = T)
  }

  // ===== Trousse de dessin (notice : TROUSSE-DESSIN.md du chantier 2.14, PROTOCOL.md §87) =====
  /*
   * k, remis à dessine(k). Un seul objet, rempli à chaque draw : huit joueurs à 60 images par seconde n'allouent rien.
   * Unités de case, centre en (0, 0), y vers le bas ; le profil se dessine vers la droite, la trousse le retourne.
   */
  const k = {
    P, N, W, mix,
    g: null, u: 0, t: 0, m: 0, det: 0, ol: 0, seed: 0,
    c: '', c2: '', lt: '', dk: '', e: '', or: '', feu: '', feu2: '', glace: '', os: '', fer: '', pierre: '', rouge: '',
    dir: 2, sd: false, dos: false, face: true, pas: 0, w: 0, marche: false, pose: '', soot: false, ghost: false
  }
  let tons = null, y0 = -0.42, passe = 0, clos = false
  const FIN = 0.42

  // Demi-plan ax·x + ay·y >= d d'un polygone (Sutherland-Hodgman) ; un polygone creux garde son bord sur la coupe, sans aire.
  function coupe(pts, ax, ay, d) {
    const out = []
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], a = ax * p[0] + ay * p[1] - d, b = ax * q[0] + ay * q[1] - d
      if (a >= 0) out.push(p)
      if ((a >= 0) !== (b >= 0)) { const f = a / (a - b); out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]) }
    }
    return out
  }
  const bande = (y, n) => max(0, min(n - 1, floor((y - y0) / (FIN - y0) * n)))
  // Couleur du corps à la hauteur y : pour une petite pièce posée sur un corps en dégradé.
  const ton = (y) => (tons ? tons[bande(y, tons.length)] : k.c)
  /*
   * Aplat ; k.c vaut « le corps » : en dégradé, le polygone est repeint par tranches de haut en bas. Chaque tranche
   * recouvre tout ce qui est dessous et non sa seule bande : deux aplats bord à bord laissaient voir le fond à la jointure.
   */
  function aplat(pts, col) {
    if (!tons || col !== k.c) { k.g.poly(pts, col); return }
    let lo = pts[0][1], hi = lo
    for (const p of pts) { lo = min(lo, p[1]); hi = max(hi, p[1]) }
    // Sur le terrain, une petite pièce (plume, patte, oreille) garde un seul ton : le budget d'appels va aux grandes formes.
    if (k.det < 2 && hi - lo < 0.3) { k.g.poly(pts, ton((lo + hi) / 2)); return }
    const n = tons.length, i0 = bande(lo, n), i1 = bande(hi, n), mince = k.det < 2 ? 0.05 : 0.012
    k.g.poly(pts, tons[i0])
    for (let i = i0 + 1; i <= i1; i++) {
      const y = y0 + (FIN - y0) * i / n
      if (hi - y < mince) break
      const p = coupe(pts, 0, 1, y)
      if (p.length > 2) k.g.poly(p, tons[i])
    }
  }
  // Points d'un arc d'ellipse, de t0 à t1 en n pas, ajoutés à out (0 : à droite, P / 2 : en bas).
  function A(x, y, rx, ry, t0, t1, n, out) {
    const l = out || []
    for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; l.push([x + cos(t) * rx, y + sin(t) * ry]) }
    return l
  }
  // Moitié droite d'une forme, du haut vers le bas, et son miroir.
  const M = (h) => h.concat(h.map((p) => [-p[0], p[1]]).reverse())

  // Polygone fermé adouci (Chaikin) : n passes, 1 par défaut, sans jamais dépasser 60 points.
  function lisse(pts, n) {
    let l = pts
    for (let i = 0; i < (n || 1) && l.length <= 30; i++) {
      const s = []
      for (let j = 0; j < l.length; j++) {
        const p = l[j], q = l[(j + 1) % l.length]
        s.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75])
      }
      l = s
    }
    return l
  }

  k.lisse = lisse
  k.ton = ton
  k.A = A
  k.M = M
  k.coupe = coupe
  k.aplat = aplat
  // Polygone, ellipse, rectangle (coins x0, y0, x1, y1, arrondi r), bordés ; nu vrai : sans contour.
  k.B = (pts, col, nu) => {
    if (!nu && passe < 2) k.g.path(pts, k.e, k.ol * 2, true)
    if (passe !== 1) aplat(pts, col)
  }
  k.O = (x, y, rx, ry, col, nu) => {
    if (!nu && passe < 2) k.g.ellipse(x, y, rx + k.ol, ry + k.ol, k.e)
    if (passe === 1) return
    if (tons && col === k.c) { const n = k.det > 1 ? 36 : 20; aplat(A(x, y, rx, ry, 0, 2 * P * (n - 1) / n, n - 1), col) }
    else k.g.ellipse(x, y, rx, ry, col)
  }
  k.R = (x0, yh, x1, yb, col, r, nu) => {
    const q = r || 0, o = k.ol
    if (!nu && passe < 2) k.g.rect(x0 - o, yh - o, x1 - x0 + 2 * o, yb - yh + 2 * o, k.e, q + o)
    if (passe === 1) return
    if (!tons || col !== k.c) { k.g.rect(x0, yh, x1 - x0, yb - yh, col, q); return }
    if (!q) { aplat([[x0, yh], [x1, yh], [x1, yb], [x0, yb]], col); return }
    const s = min(q, (x1 - x0) / 2, (yb - yh) / 2), l = []
    A(x1 - s, yh + s, s, s, -P / 2, 0, 4, l)
    A(x1 - s, yb - s, s, s, 0, P / 2, 4, l)
    A(x0 + s, yb - s, s, s, P / 2, P, 4, l)
    aplat(A(x0 + s, yh + s, s, s, P, 1.5 * P, 4, l), col)
  }
  // Membre : trait bordé d'épaisseur ep le long de pts (patte, bras, corne fine, queue).
  k.L = (pts, col, ep, nu) => {
    if (!nu && passe < 2) k.g.path(pts, k.e, ep + 2 * k.ol, false)
    if (passe !== 1) k.g.path(pts, tons && col === k.c ? ton((pts[0][1] + pts[pts.length - 1][1]) / 2) : col, ep, false)
  }
  // Une seule ombre pour plusieurs formes : fn est jouée deux fois, contours puis aplats (bras et tronc du cactus).
  k.U = (fn) => { passe = 1; fn(); passe = 2; fn(); passe = 0 }

  // Vie au repos : idle, onde de -1 à 1 ; tour, fraction de 0 à 1 qui repart ; figées quand l'écran réduit les mouvements.
  // NOTE 2026-12-24 (E53, coût à huit joueurs) : sur le terrain, la vie au repos prend onze valeurs au plus. Une forme qui
  // repasse par une pose déjà vue garde son tracé (kernel.js, s.path) ; à cette taille, un cran vaut moins d'un pixel.
  k.idle = (hz, ph) => { const v = sin(k.t * 2 * P * hz + (ph || 0) + k.seed); return k.m * (k.det > 1 ? v : Math.round(v * 5) / 5) }
  k.tour = (hz, ph) => { const v = (k.m > 0 ? k.t * hz + k.seed * 0.37 : 0) + (ph || 0); return v - floor(v) }

  /*
   * Yeux centrés en (x, y), rayon r, demi-écart gap (0 : un seul œil). Profil serré vers la droite ; dos sans yeux ;
   * fermés en suie et au clignement. o : true (yeux fixes, à la même place de profil) ou { fixe, fin (0 à 0,8 : paupière
   * qui plonge vers le milieu, regard dur), lueur (couleur à la place du blanc), trait (teinte de l'œil fermé) }.
   * Triste : paupière qui tombe vers le dehors, sourcil relevé et une larme.
   */
  k.E = (x, y, r, gap, o) => {
    if (k.dos) return
    const q = o === true ? FIXE : o || RIEN, s = k.sd && !q.fixe ? 0.6 : 1, tr = k.pose === 'triste'
    const fin = tr ? -0.35 : q.fin || 0
    for (let j = gap ? -1 : 1; j < 2; j += 2) {
      const cx = x + j * gap * s + (s < 1 ? gap * 0.6 + r * 0.2 : 0), px = cx + (k.sd ? r * 0.4 : 0)
      if (clos) { k.g.rect(cx - r, y - r * 0.15, r * 2, r * 0.3, q.trait || N); continue }
      if (!fin) {
        k.g.ellipse(cx, y, r, r * 1.15, q.lueur || W)
        k.g.circle(px, y + r * 0.2, r * 0.55, N)
        continue
      }
      // Un œil seul n'a pas de dehors : sa paupière tombe droit. De profil, elle plonge vers l'avant.
      const pente = gap ? (k.sd && !q.fixe ? -1 : j) * fin : 0, haut = y - r * (tr ? 0.25 : 0.55 - abs(fin) * 0.4)
      const sous = (pts) => coupe(pts, pente, 1, haut + pente * cx)
      const n = k.det > 1 ? 20 : 10
      const blanc = sous(A(cx, y, r, r * 1.15, 0, 2 * P * (n - 1) / n, n - 1)), iris = sous(A(px, y + r * 0.25, r * 0.5, r * 0.6, 0, 2 * P * 9 / 10, 9))
      if (blanc.length > 2) k.g.poly(blanc, q.lueur || W)
      if (iris.length > 2) k.g.poly(iris, N)
      if (!tr || !k.det) continue
      const ep = max(r * 0.3, 0.025), col = q.trait || N
      if (gap) k.g.line(cx + j * r * 1.1, y - r * 1.3, cx - j * r * 0.6, y - r * 1.95, col, ep)
      else k.g.path([[cx - r * 1.1, y - r * 1.3], [cx, y - r * 1.95], [cx + r * 1.1, y - r * 1.3]], col, ep, false)
    }
    if (tr && k.det && !clos) larme(x - gap * s - r * 0.3, y + r * 2, r * 0.42)
  }
  const RIEN = Object.freeze({}), FIXE = Object.freeze({ fixe: true })
  function larme(x, y, r) {
    k.g.poly([[x, y - r * 2.4], [x - r * 0.9, y - r * 0.3], [x + r * 0.9, y - r * 0.3]], k.glace)
    k.g.circle(x, y, r, k.glace)
  }
  // Bouche de largeur l : grande ouverte en joie, retournée en triste ; au repos, rien, ou un sourire si repos est vrai.
  k.bouche = (x, y, l, repos, trait) => {
    if (k.dos || !k.det || k.soot) return
    const cx = x + (k.sd ? l * 0.7 : 0), h = l / 2, ep = max(l * 0.2, 0.028), col = trait || N
    if (k.pose === 'joie') {
      k.g.pie(cx, y, h, 0, P, col)
      if (k.det > 1) k.g.pie(cx, y + h * 0.42, h * 0.5, 0, P, ALERTE)
    } else if (k.pose === 'triste') k.g.path(A(cx, y + h * 0.8, h, h * 0.7, P * 1.15, P * 1.85, 6), col, ep, false)
    else if (repos) k.g.path(A(cx, y - h * 0.35, h, h * 0.7, P * 0.15, P * 0.85, 6), col, ep, false)
  }
  // Bras des poses pour un Skin qui n'en a pas : levés en joie, ballants en triste, rien au repos. À appeler avant le corps.
  k.bras = (x, y, col, ep) => {
    if (!k.pose || k.dos) return
    const joie = k.pose === 'joie', v = joie ? k.idle(2, 0) * 0.04 : 0
    for (let j = -1; j < 2; j += 2) {
      k.L([[j * x, y], [j * (joie ? x + 0.12 : x + 0.15), y + (joie ? -0.12 : 0.1)], [j * (joie ? 0.5 : x + 0.12), joie ? -0.5 + v * j : y + 0.3]], col || k.c, ep || 0.09)
    }
  }
  /*
   * Flamme sans contour : base centrée en (x, y), largeur l, hauteur h, vers le haut (ang, en radians, la penche vers la
   * droite). Deux aplats, un seul en petit ; elle ondule au repos. Couleurs : feu et feu2, ou celles qu'on lui donne.
   */
  k.flamme = (x, y, l, h, ang, dehors, dedans) => {
    const ca = cos(ang || 0), sa = sin(ang || 0)
    for (let j = 0; j < (k.det ? 2 : 1); j++) {
      const q = j ? 0.52 : 1, v = k.idle(1.7, x * 9 + j) * 0.22 * l, L = l * q / 2, H = h * q * (1 + k.idle(2.6, j * 2) * 0.08)
      const n = k.det > 1 ? 12 : 7, d = [], q2 = []
      for (let i = 0; i <= n; i++) {
        const f = i / n, b = L * (f < 0.25 ? 0.35 + 0.65 * sin(f * 2 * P) : Math.pow((1 - f) / 0.75, 1.25)), axe = v * f * f
        d.push([axe + b, -H * f])
        if (i < n) q2.push([axe - b, -H * f])
      }
      const pts = d.concat(q2.reverse())
      k.g.poly(pts.map((p) => [x + p[0] * ca - p[1] * sa, y + p[0] * sa + p[1] * ca]), j ? dedans || k.feu2 : dehors || k.feu)
    }
  }
  // n braises qui montent dans la boîte de base (x, y), largeur l, hauteur h ; en grand seulement.
  k.braises = (x, y, l, h, n, col) => {
    if (k.det < 2 || k.soot) return
    for (let i = 0; i < n; i++) {
      const v = k.tour(0.45, i * 0.618), b = ((i * 0.382 + 0.19) % 1 - 0.5) * l
      k.g.circle(x + b + sin(v * 5 + i) * 0.03, y - v * h, 0.022 * (1.15 - v), col || k.feu2)
    }
  }
  // Rangée de n dents de x0 à x1, pointe à h sous y (h négatif : vers le haut).
  k.dents = (x0, x1, y, h, n, col) => {
    const s = (x1 - x0) / n, l = [[x0, y]]
    for (let i = 0; i < n; i++) l.push([x0 + s * (i + 0.5), y + h], [x0 + s * (i + 1), y])
    k.g.poly(l, col || k.os)
  }
  k.etoile = (x, y, r, rot, col) => {
    const l = []
    for (let i = 0; i < 10; i++) { const q = i & 1 ? r * 0.45 : r, t = (rot || 0) - P / 2 + i * P / 5; l.push([x + cos(t) * q, y + sin(t) * q]) }
    k.g.poly(l, col || k.or)
  }

  const DESSINS = Object.create(null)
  function SKIN(id, d) {
    const q = LIST[indexOf(id)]
    if (!q) throw new Error('Skin inconnu : ' + id)
    q.haut = d.haut
    q.ventre = d.ventre
    q.tilt = d.tilt
    DESSINS[id] = d
  }

  // >>> DESSINS (scripts/make-skins.js, sources : sdk/kernel/skins/<id>.js ; ne pas éditer ici)
  ;(function () {
// Bobine : bobine de fil vivante, ventre de fil rebondi entre deux flasques, et le bout du fil qui dépasse. Le gratuit.
SKIN('bobine', {
  haut: -0.42, ventre: 0.15, tilt: 0.06,
  dessine(k) {
    const { g, w, sd, P } = k, triste = k.pose === 'triste', big = k.det > 1
    for (let j = -1; j < 2; j += 2) k.O(j * 0.17 + (sd ? 0.05 : 0), 0.375 - Math.max(0, j * w) * 0.07, 0.12, 0.05, k.dk)
    // Le bout du fil sort du moyeu, fait une boucle molle et ondule ; il pend quand Bobine est triste, se dresse en joie.
    const v = k.idle(0.7, 0) * 0.025, h = k.pose === 'joie' ? 0.04 : 0, fil = [[0.01, -0.38]]
    k.A(0.12, -0.46, 0.11, 0.105 + h, P, 1.85 * P, 6, fil)
    if (triste) fil.push([0.27, -0.42], [0.35, -0.36], [0.44, -0.35])
    else fil.push([0.26, -0.46 - h], [0.31, -0.455 - h + v], [0.36, -0.48 - h + v], [0.41 + v, -0.54 - h + v])
    k.L(fil, k.c, 0.06)
    k.bras(0.28, 0.02)
    // Le ventre porte la couleur : c'est du fil, il se bombe entre deux flasques nettement plus larges.
    k.B(k.M([[0.2, -0.32], [0.28, -0.21], [0.325, -0.1], [0.335, 0], [0.32, 0.1], [0.27, 0.2], [0.2, 0.28]]), k.c)
    if (big) {
      // NOTE 2026-12 (E53) : deux tours de fil suffisent ; huit hachures aux flancs brouillaient le ventre.
      for (const q of k.dos ? [[-0.225, 0.25], [-0.08, 0.31], [0.07, 0.31]] : [[-0.225, 0.25], [0.15, 0.27]]) g.path(k.A(0, q[0], q[1], 0.045, 0.04 * P, 0.96 * P, 8), k.dk, 0.017, false)
      if (!k.dos) for (let j = -1; j < 2; j += 2) g.ellipse(sd ? 0.09 + j * 0.15 : j * 0.21, 0.09, 0.045, 0.03, k.lt)
    } else if (k.det) {
      g.path(k.A(0, -0.23, 0.25, 0.05, 0, P, 6), k.dk, 0.035, false)
      if (k.dos) for (const y of [-0.08, 0.06]) g.path(k.A(0, y, 0.31, 0.05, 0, P, 6), k.dk, 0.035, false)
    }
    k.R(-0.43, 0.22, 0.43, 0.345, k.lt, 0.062)
    k.R(-0.46, -0.42, 0.46, -0.285, k.lt, 0.067)
    if (big) { g.rect(-0.37, -0.39, 0.3, 0.026, k.W, 0.013) }
    k.E(0, -0.05, 0.11, 0.125)
    k.bouche(0, 0.125, 0.13, big)
  }
})
  })()
  ;(function () {
// Boulon : robot à une roue, écrou au crâne, un seul œil derrière sa visière, des clés plates pour mains.
// Main : mâchoire ouverte vers le bas (s = 1) ou vers le haut (s = -1).
function main(k, x, y, s) {
  k.B([[-0.085, 0.13], [-0.095, 0.02], [-0.05, -0.05], [0.05, -0.05], [0.095, 0.02], [0.085, 0.13], [0.035, 0.12], [0.035, 0.05], [-0.035, 0.05], [-0.035, 0.12]].map((p) => [x + p[0], y + s * p[1]]), k.fer)
}
SKIN('boulon', {
  haut: -0.46, ventre: 0.02, tilt: 0.05,
  dessine(k) {
    const { g, P, sd, det, N, w } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', pneu = k.mix(k.pierre, N, 0.55)
    // Roue à rayons, vue de côté sous tous les angles : de face, une bande de roulement se lisait comme un cou.
    k.O(0, 0.25, 0.17, 0.17, k.dk)
    g.circle(0, 0.25, 0.1, k.fer)
    for (let i = 0; i < 2; i++) { const t = k.pas + i * P / 2, a = Math.cos(t) * 0.1, b = Math.sin(t) * 0.1; g.line(-a, 0.25 - b, a, 0.25 + b, k.dk, det > 1 ? 0.024 : 0.035) }
    const v = k.idle(joie ? 2 : 0.6, 0) * 0.02
    if (sd) {
      // De profil : sac à dos derrière, un seul bras tendu devant ; le second brouillait la caisse.
      k.R(-0.42, -0.3, -0.2, 0.04, k.dk, 0.05)
      k.L([[0.25, 0.02], [0.43, 0.04], [0.45, -0.16 - w * 0.05]], k.c, 0.07)
      main(k, 0.45, -0.17 - v - w * 0.05, -1)
    } else {
      for (let j = -1; j < 2; j += 2) {
        const x = j * (joie ? 0.45 : 0.44), haut = joie || (j > 0 && !triste), y = triste ? 0.18 : haut ? -0.34 + v * j : 0.06 - v - w * 0.05
        k.L([[j * 0.27, -0.12], [j * 0.42, -0.12], [x, y]], k.c, 0.07)
        main(k, x, y, haut ? -1 : 1)
      }
    }
    // Écrou à six pans : deux arêtes le font lire comme tel.
    k.B([[-0.16, -0.53], [-0.1, -0.61], [0.1, -0.61], [0.16, -0.53], [0.1, -0.42], [-0.1, -0.42]], k.fer)
    if (det > 1) for (let j = -1; j < 2; j += 2) g.line(j * 0.055, -0.59, j * 0.055, -0.46, pneu, 0.016)
    k.R(-0.31, -0.45, 0.31, 0.13, k.c, 0.13)
    if (det > 1) g.path([[-0.25, -0.33], [-0.23, -0.38], [-0.17, -0.41]], k.lt, 0.024, false)
    if (k.dos) {
      k.R(-0.18, -0.34, 0.18, -0.04, k.dk, 0.05)
      if (det) for (const y of [-0.26, -0.19, -0.12]) g.line(-0.11, y, 0.11, y, k.lt, det > 1 ? 0.02 : 0.03)
      return
    }
    const x = sd ? 0.07 : 0
    k.R(x - 0.23, -0.365, x + 0.23, -0.127, N, 0.11)
    if (joie && !k.soot) g.path(k.A(x, -0.19, 0.11, 0.11, P * 1.1, P * 1.9, 8), k.glace, 0.045, false)
    else k.E(x, -0.25, 0.1, 0, { lueur: k.glace, trait: k.glace })
    if (sd && det) g.circle(-0.18, 0, 0.045, k.dk)
    // Voyants : ils courent au repos, tous allumés en joie, un seul en triste.
    if (det > 1) {
      const n = Math.floor(k.tour(0.6, 0) * 3)
      for (let i = 0; i < 3; i++) g.circle(x + (i - 1) * 0.08, 0.08, 0.026, joie || (triste ? i === 1 : i === n) ? k.or : k.dk)
    }
  }
})
  })()
  ;(function () {
// Braisille : renard au museau fin, gants et bas sombres, dont la queue est un brasier plus haut que lui.
// Côtés courbes et sommets vifs : [x, y] tire droit, [x, y, cx, cy] courbe vers le sommet suivant ; ouvert : sans retour.
const trait = (s, n, ouvert) => {
  const l = []
  for (let i = 0; i < s.length; i++) {
    const p = s[i], q = s[(i + 1) % s.length]
    if (p.length < 4 || (ouvert && i === s.length - 1)) { l.push([p[0], p[1]]); continue }
    for (let j = 0; j < n; j++) {
      const t = j / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t
      l.push([a * p[0] + b * p[2] + c * q[0], a * p[1] + b * p[3] + c * q[1]])
    }
  }
  return l
}
// Trois langues de feu sur une base ronde. Le haut de la flamme ondule, sa base tient au corps.
const QUEUE = [[-0.02, 0.34, 0.3, 0.46], [0.27, 0.12, 0.28, -0.04], [0.17, -0.16, 0.3, -0.36], [0.06, -0.62, 0.1, -0.4],
  [-0.02, -0.28, -0.03, -0.4], [-0.13, -0.46, -0.06, -0.28], [-0.14, -0.1, -0.2, -0.16], [-0.27, -0.24, -0.16, -0.06], [-0.2, 0.12, -0.18, 0.28]]
// De face, elle déborde d'un seul côté : ventre large, pointe au-dessus de l'oreille.
const COTE = [[-0.24, 0.34, 0.1, 0.46], [0.23, 0.1, 0.23, -0.04], [0.28, -0.2, 0.18, -0.16], [0.14, -0.06, 0.24, -0.3],
  [0.17, -0.66, 0.02, -0.4], [-0.06, -0.1, -0.12, 0.1]]
// Place la queue : pied en (x, y), penchée de ang vers la droite, taille e.
const queue = (k, forme, x, y, ang, e) => {
  const ca = Math.cos(ang), sa = Math.sin(ang), bas = k.pose === 'triste' ? 0.72 : k.pose === 'joie' ? 1.06 : 1
  const tons = [k.feu, k.mix(k.feu, k.feu2, 0.5), k.feu2]
  for (let j = 0; j <= Math.min(2, k.det + 1); j++) {
    const q = [1, 0.7, 0.42][j]
    const pts = trait(forme, k.det > 1 ? 5 : 3).map((p) => {
      const f = Math.max(0, 0.34 - p[1]), h = (p[1] - 0.34) * q * e * bas * (1 + k.idle(2.3, j * 2) * 0.04)
      const v = p[0] * q * e + k.idle(1.3, f * 4 + j) * 0.04 * f * e
      return [x + v * ca - h * sa, y + v * sa + h * ca]
    })
    k.g.poly(pts, tons[j])
  }
}
SKIN('braisille', {
  haut: -0.36, ventre: 0.19, tilt: 0.07,
  dessine(k) {
    const { g, c, lt, sd, w, B, L } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', grand = k.det > 1
    const gant = k.mix(k.dk, k.N, 0.35)
    if (sd) {
      queue(k, QUEUE, -0.16, 0.2, -0.43, 0.82)
      L([[-0.1, 0.14], [-0.13 - w * 0.1, 0.27], [-0.09 - w * 0.12, 0.395]], gant, 0.06)
      L([[0.21, 0.14], [0.21 + w * 0.12, 0.395]], gant, 0.06)
      B([[0.1, -0.3], [0.17, -0.6], [0.26, -0.28]], gant)
      B(trait([[-0.26, 0.04, -0.22, -0.08], [0.02, -0.04, 0.2, -0.1], [0.27, 0.04, 0.3, 0.2], [0.14, 0.23, -0.02, 0.13], [-0.16, 0.24, -0.3, 0.2]], 5), c)
      if (grand) g.poly(trait([[0.1, 0.02], [0.27, 0.0, 0.31, 0.12], [0.22, 0.2], [0.18, 0.13], [0.14, 0.17]], 3), lt)
      L([[-0.18, 0.13], [-0.22 + w * 0.1, 0.27], [-0.18 + w * 0.12, 0.395]], gant, 0.07)
      L([[0.13, 0.15], [0.13 - w * 0.12, 0.395]], gant, 0.07)
      const o = triste ? [[-0.02, -0.26, -0.16, -0.38], [-0.24, -0.2, -0.06, -0.14], [0.08, -0.2]] : [[-0.03, -0.22, -0.08, -0.46], [0.0, -0.63, 0.14, -0.5], [0.18, -0.3]]
      B(trait([[0.0, -0.28, 0.12, -0.42], [0.28, -0.28, 0.36, -0.14], [0.55, -0.1, 0.48, 0.03], [0.28, 0.05], [0.2, 0.04], [0.14, 0.11], [0.08, 0.03], [-0.02, 0.05], [-0.02, -0.04], [-0.1, -0.08, -0.06, -0.2]], 5), c)
      B(trait(o, 5), c)
      if (k.det) g.poly(trait([[0.55, -0.1, 0.48, 0.03], [0.28, 0.05], [0.2, 0.04], [0.14, 0.11], [0.1, 0.02, 0.26, -0.08]], 4), lt)
      if (grand && !triste) g.poly(trait([[0.02, -0.3], [0.02, -0.53, 0.1, -0.44], [0.11, -0.33]], 3), gant)
      g.circle(0.53, -0.1, 0.035, k.N)
      k.E(0.22, -0.17, 0.07, 0, { fixe: true, fin: 0.35 })
      return
    }
    const dos = k.dos
    if (!dos) queue(k, COTE, 0.29, 0.36, 0.02, 0.95)
    for (const j of [-1, 1]) L([[j * 0.1, 0.22], [j * 0.12, 0.395 - Math.max(0, j * w) * 0.08]], gant, 0.09)
    B(k.M(trait([[0, -0.05], [0.16, -0.04, 0.2, 0.14], [0.19, 0.26, 0.12, 0.35], [0, 0.33]], 4, true)), c)
    // Plastron de fourrure : clair, le numéro de place s'y lit.
    if (!dos && k.det) g.poly(k.M([[0, 0], [0.13, 0.04], [0.12, 0.17], [0.09, 0.2], [0.06, 0.28], [0.03, 0.27], [0, 0.32]]), lt)
    const o = triste ? [[0.16, -0.32, 0.3, -0.42], [0.47, -0.2, 0.36, -0.2], [0.33, -0.17]] : [[0.12, -0.35, 0.16, -0.52], [0.31, -0.62, 0.38, -0.46], [0.33, -0.23]]
    B(k.M(trait([[0, -0.36], ...o, [0.33, -0.14], [0.4, -0.06], [0.33, -0.04], [0.33, 0.02], [0.25, 0.01, 0.12, 0.1], [0, 0.12]], 4, true)), c)
    if (k.det && !triste) for (const j of [-1, 1]) g.poly([[j * 0.18, -0.36], [j * 0.29, -0.55], [j * 0.29, -0.31]], gant)
    if (dos) {
      // NOTE 2026-12 : la queue part des reins et se jette à l'opposé de la face ; droite, elle cachait la couleur du joueur.
      if (k.det) g.poly([[0, -0.35], [0.045, -0.12], [0, 0.14], [-0.045, -0.12]], k.dk)
      queue(k, QUEUE, -0.03, 0.26, -0.72, 0.8)
      return
    }
    if (k.pose) {
      const v = k.idle(2, 0) * 0.03
      for (const j of [-1, 1]) L(joie ? [[j * 0.17, 0.17], [j * 0.36, 0.11], [j * 0.46, -0.1 + j * v]] : [[j * 0.17, 0.13], [j * 0.25, 0.22], [j * 0.2, 0.33]], gant, 0.075)
    }
    // Masque : deux joues claires qui se rejoignent au museau.
    if (k.det) g.poly(k.M(trait([[0, -0.03], [0.05, -0.06, 0.2, -0.1], [0.4, -0.06], [0.33, -0.04], [0.33, 0.02], [0.25, 0.01, 0.12, 0.1], [0, 0.12]], 3, true)), lt)
    g.ellipse(0, 0.015, 0.045, 0.032, k.N)
    if (grand) k.flamme(0, -0.2, 0.1, 0.15, 0)
    k.E(0, -0.15, 0.078, 0.155, { fin: 0.4 })
    if (joie) k.bouche(0, 0.05, 0.12)
    k.braises(0.47, 0, 0.16, 0.6, 5)
  }
})
  })()
  ;(function () {
// Caboche : idole de pierre fendue, dont un éclat flotte sur la lueur qui le retient, poings détachés, mousse au flanc.
SKIN('caboche', {
  haut: -0.5, ventre: 0.24, tilt: 0.09,
  dessine(k) {
    const { g, sd, w, B, det } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', fin = det > 1
    const teint = (y, t) => k.mix(k.ton(y), t > 0 ? k.W : k.N, Math.abs(t))
    // Une seule lueur pour la fente, la rune et les yeux : elle respire, et s'éteint à demi quand l'idole est triste.
    const lueur = k.soot ? k.dk : k.mix('#2fb3ad', '#c4fff2', triste ? 0.1 : 0.62 + 0.38 * k.idle(0.35, 0))
    const mousse = k.soot ? k.dk : '#549e5b'
    const vol = k.idle(0.4, 1) * 0.014 - (joie ? 0.04 : triste ? -0.03 : 0)

    for (let j = -1; j < 2; j += 2) {
      const l = Math.max(0, j * w) * 0.08, x = j * 0.14 + (sd ? j * w * 0.05 : 0)
      B([[x - 0.11, 0.26 - l], [x + 0.11, 0.26 - l], [x + 0.13, 0.42 - l], [x - 0.13, 0.42 - l]], teint(0.4, -0.3))
    }
    const poing = (x, y) => {
      B([[x - 0.09, y - 0.07], [x - 0.04, y - 0.11], [x + 0.06, y - 0.1], [x + 0.1, y - 0.03], [x + 0.08, y + 0.08], [x - 0.06, y + 0.1], [x - 0.1, y + 0.03]], k.c)
      if (fin) for (const v of [-0.025, 0.03]) g.line(x + v, y + (joie ? -0.09 : 0.03), x + v, y + (joie ? -0.02 : 0.085), k.e, 0.016)
    }
    if (sd) poing(0.36 - w * 0.08, joie ? -0.44 : triste ? 0.31 : 0.24 + vol)

    // Tête : la fente court du sommet à la tempe, l'éclat se pose de l'autre côté du vide.
    const tete = sd
      ? [[-0.05, -0.49], [0.15, -0.52], [0.22, -0.42], [0.22, 0.08], [0.25, 0.3], [-0.2, 0.32], [-0.33, 0.04], [-0.32, -0.14], [-0.09, -0.22], [-0.13, -0.33], [-0.01, -0.39]]
      : [[-0.2, -0.5], [0.07, -0.52], [0.01, -0.4], [0.12, -0.33], [0.08, -0.23], [0.35, -0.13], [0.35, 0.06], [0.25, 0.32], [-0.25, 0.32], [-0.35, 0.06], [-0.35, -0.4], [-0.28, -0.5]]
    const s = sd ? -1 : 1, dx = sd ? 0.03 : 0
    g.poly([[0.02, -0.5], [0.28, -0.47], [0.36, -0.11], [0, -0.22]].map((p) => [p[0] * s + dx, p[1]]), lueur)
    B(tete, k.c)
    // Signe gravé : un creux sombre d'abord, pour que la lueur se lise aussi sur une pierre claire.
    const grave = (pts, ep, ferme) => { if (fin || k.dos) g.path(pts, k.dk, ep + 0.034, ferme); g.path(pts, lueur, ep, ferme) }
    B([[0.14, -0.58], [0.29, -0.55], [0.4, -0.39], [0.4, -0.27], [0.19, -0.345], [0.22, -0.43], [0.11, -0.48]].map((p) => [p[0] * s + dx, p[1] + vol]), fin ? k.c : k.ton(-0.4))
    if (fin) {
      // Pierre taillée : la lumière sur une arête et sur l'éclat, rien de plus (E53 : ni veine, ni joints, ni ombre de mâchoire).
      if (!sd) g.poly([[-0.335, -0.3], [-0.27, -0.33], [-0.28, 0.06], [-0.19, 0.3], [-0.24, 0.3], [-0.335, 0.06]], teint(0, 0.28))
      g.poly([[0.17, -0.56], [0.28, -0.535], [0.38, -0.39], [0.32, -0.4], [0.25, -0.5]].map((p) => [p[0] * s + dx, p[1] + vol]), teint(-0.4, 0.4))
    }
    // Mousse : un coussinet rond, au flanc. Au front et en frange, elle faisait des cheveux.
    const coussin = (x, y, r) => { const l = k.A(x - r * 0.9, y + r * 0.2, r * 0.7, r * 0.7, 0.75 * k.P, 1.45 * k.P, 5); k.A(x, y - r * 0.25, r * 0.8, r * 0.8, 1.2 * k.P, 1.8 * k.P, 5, l); return k.A(x + r * 0.9, y + r * 0.2, r * 0.7, r * 0.7, 1.55 * k.P, 2.25 * k.P, 5, l) }
    B(coussin(sd ? -0.25 : -0.32, sd ? 0.2 : 0.12, sd ? 0.09 : 0.08), mousse, !fin)

    if (k.dos) {
      grave([[0, -0.12], [-0.13, 0.02], [0, 0.16], [0.13, 0.02], [0, -0.12], [0, 0.24]], 0.045, false)
    } else if (sd) {
      // Profil : arcade, nez et menton en dalles qui avancent.
      const roc = teint(-0.2, 0.3)
      if (fin) g.rect(0.03, -0.14, 0.19, 0.17, k.dk, 0.03)
      k.E(0.12, -0.05, 0.068, 0, { fixe: true, lueur, trait: k.soot ? k.lt : k.N, fin: joie ? 0.1 : 0.35 })
      B([[0.2, -0.15], [0.3, -0.15], [0.43, 0.04], [0.2, 0.08]], teint(-0.05, 0.3), !fin)
      B([[-0.03, -0.24], [0.35, -0.25], [0.37, -0.16], [0.3, -0.12], [0.01, -0.13]], roc, !fin)
      g.rect(0.07, 0.115, 0.17, joie ? 0.12 : 0.04, k.N, 0.01)
      if (joie) k.dents(0.09, 0.23, 0.115, 0.05, 2)
      if (det) grave([[-0.15, -0.1], [-0.23, 0], [-0.15, 0.1], [-0.07, 0]], 0.036, true)
    } else {
      if (fin) for (let j = -1; j < 2; j += 2) g.rect(j * 0.15 - 0.095, -0.13, 0.19, 0.165, k.dk, 0.04)
      // Arcade et nez : deux dalles en grand, une seule en T sur le terrain.
      B([[-0.3, -0.23], [0.3, -0.23], [0.26, -0.13], [0.05, -0.12]].concat(fin ? [] : [[0.08, 0.05], [-0.08, 0.05]], [[-0.05, -0.12], [-0.26, -0.13]]), teint(-0.2, 0.3), !fin)
      k.E(0, -0.045, 0.068, 0.15, { lueur, trait: k.soot ? k.lt : k.N, fin: joie ? 0.1 : 0.35 })
      if (fin) g.poly([[-0.045, -0.13], [0.045, -0.13], [0.085, 0.06], [-0.085, 0.06]], teint(-0.05, 0.3))
      if (det) {
        // Le losange du front est serré : son creux se remplit, il fait un joyau.
        g.poly([[-0.05, -0.47], [-0.14, -0.35], [-0.05, -0.23], [0.04, -0.35]], k.dk)
        g.path([[-0.05, -0.41], [-0.1, -0.35], [-0.05, -0.29], [0, -0.35]], lueur, fin ? 0.03 : 0.036, true)
      }
      if (joie) { g.rect(-0.14, 0.09, 0.28, 0.14, k.N, 0.02); k.dents(-0.12, 0.12, 0.09, 0.05, 3) }
      else if (triste) g.path([[-0.12, 0.18], [-0.07, 0.125], [0.07, 0.125], [0.12, 0.18]], k.N, 0.04, false)
      else g.rect(-0.12, 0.105, 0.24, 0.05, k.N, 0.01)
    }
    if (sd) poing(-0.1 + w * 0.14, joie ? -0.34 : triste ? 0.32 : 0.24 - vol)
    else for (let j = -1; j < 2; j += 2) poing(j * 0.45, joie ? -0.36 + vol : triste ? 0.32 : 0.21 + vol * j - j * w * 0.06)
  }
})
  })()
  ;(function () {
// Cèpe : champignon joufflu, pied ventru sous un grand chapeau de travers où pousse un tout petit frère.
SKIN('cepe', {
  haut: -0.5, ventre: 0.3, tilt: 0.07,
  dessine(k) {
    const { g, w, sd, dos, P } = k, big = k.det > 1, triste = k.pose === 'triste', joie = k.pose === 'joie'
    // En joie, il soulève son chapeau à deux mains, comme on salue ; triste, le chapeau lui tombe sur les yeux.
    const b = triste ? 0.03 : joie ? -0.06 - Math.abs(k.idle(1.2, 0)) * 0.03 : k.idle(0.5, 0) * 0.008
    for (let j = -1; j < 2; j += 2) k.O(j * 0.15 + (sd ? 0.04 : 0), 0.38 - Math.max(0, j * w) * 0.07, 0.12, 0.045, k.dk)
    if (triste) k.bras(0.24, 0.16, k.lt, 0.085)
    else if (joie && !dos) for (let j = -1; j < 2; j += 2) k.L([[j * 0.27, 0.22], [j * 0.42, 0.17], [j * 0.45, -0.02 + b]], k.lt, 0.085)
    k.B(k.lisse(k.M([[0.15, -0.1], [0.19, 0.03], [0.345, 0.2], [0.28, 0.37], [0.1, 0.39]]), 2), k.lt)
    // Chapeau de travers, lourd à gauche et en pente à droite, bord épais.
    k.B(k.lisse([[-0.54, 0.03 + b], [-0.56, -0.24 + b], [-0.38, -0.52 + b], [-0.08, -0.57 + b], [0.16, -0.38 + b], [0.45, -0.21 + b], [0.55, -0.05 + b], [0.3, 0.03 + b], [-0.28, 0.07 + b]], 2), k.c)
    // Le petit frère pousse sur la pente : il se penche au repos, sautille en joie, s'affale en triste.
    const v = k.idle(0.8, 1) * 0.015 + (triste ? 0.05 : 0), h = (joie ? Math.abs(k.idle(1.2, 0)) * 0.03 : triste ? -0.01 : 0) - b
    const px = 0.36 + v, py = -0.455 - h
    k.L([[0.35, -0.25 + b], [px - 0.005, py + 0.02]], k.lt, 0.11)
    k.B(k.A(px, py, 0.155, 0.125, P, 2 * P, 10, k.A(px, py, 0.155, 0.035, 0, P, 5)), k.c)
    if (big && !dos) for (let j = -1; j < 2; j += 2) g.circle(px - 0.005 + j * 0.025, py + 0.085, 0.013, k.N)
    if (!dos) {
      const lam = k.mix(k.lt, k.dk, 0.75)
      g.ellipse(0, -0.02 + b, 0.4, 0.07, lam)
      if (big) for (let i = -3; i < 4; i++) g.line(i * 0.05, -0.08 + b + i * i * 0.002, i * 0.115, 0.045 + b - i * i * 0.006, k.dk, 0.014)
    }
    if (big) {
      // Un reflet au bord et des stries en éventail : des taches rondes rappelaient un champignon bien trop connu.
      g.path(k.A(-0.2, -0.22 + b, 0.275, 0.27, 1.03 * P, 1.45 * P, 9), k.lt, 0.028, false)
      for (const q of [[-0.36, -0.09, -0.29, -0.24], [-0.1, -0.08, -0.1, -0.29], [0.19, -0.1, 0.08, -0.27]]) g.line(q[0], q[1] + b, q[2], q[3] + b, k.dk, 0.017)
      if (!dos) {
        for (let j = -1; j < 2; j += 2) g.ellipse(sd ? 0.09 + j * 0.15 : j * 0.22, 0.24, 0.05, 0.034, k.mix(k.lt, k.c, 0.6))
      }
    }
    k.E(0, 0.13, 0.095, 0.115)
    k.bouche(0, joie ? 0.245 : 0.27, joie ? 0.17 : 0.12, big)
  }
})
  })()
  ;(function () {
// Cornac : scarabée géant en armure. Épaulières à pointe, visière noire à deux braises, corne épaisse qui se fend en deux
// pointes vives.
// NOTE 2026-12 : la fourche reste ouverte, bouts vers l'extérieur ; refermée en croissant, elle se lisait comme une clé plate.
// En joie les élytres s'ouvrent sur deux ailes qui vibrent ; au repos : reflet qui passe, élytres.
SKIN('cornac', {
  haut: -0.24, ventre: 0.23, tilt: 0.05, ombre: 0.42,
  dessine(k) {
    const { g, sd, dos, w, det, B, L, M, N, W, lisse, coupe } = k, joie = k.pose === 'joie', triste = k.pose === 'triste'
    const grand = det > 1, AMBRE = '#ffc93d', fremit = k.idle(0.5, 0) * 0.014
    const clair = (y, t) => k.mix(k.ton(y), W, t)
    // Reflet qui traverse une plaque, puis se fait attendre.
    const reflet = (pts, x0, x1) => {
      const v = k.tour(0.25, 0.42)
      if (!grand || k.soot || v > 0.5) return
      const x = x0 + (x1 - x0) * v * 2, p = coupe(coupe(pts, 1, 0.45, x - 0.05), -1, -0.45, -x - 0.05)
      if (p.length > 2) g.poly(p, clair(-0.2, 0.4))
    }
    // Pièce cachée aux deux tiers : un seul ton sur le terrain, le budget va au dôme et à la corne.
    const corps = grand ? k.c : k.ton(0.2)
    const pied = (s) => 0.4 - Math.max(0, s * w) * 0.09
    // Main à deux crochets, tournée de rot (0 : vers la droite) ; sans contour sur le terrain.
    const griffe = (x, y, rot) => {
      const ca = Math.cos(rot), sa = Math.sin(rot)
      const p = [[-0.03, -0.06], [0.07, -0.1], [0.16, -0.04], [0.06, -0.025], [0.06, 0.025], [0.16, 0.04], [0.07, 0.1], [-0.03, 0.06]]
      B(p.map((q) => [x + q[0] * ca - q[1] * sa, y + q[0] * sa + q[1] * ca]), k.or, !grand)
    }

    if (sd) {
      const p = w * 0.14
      L([[-0.12, 0.2], [-0.06 - p, 0.29], [-0.16 - p, pied(-1)], [-0.05 - p, pied(-1)]], k.dk, 0.085)
      if (joie) B(lisse([[-0.06, -0.1], [-0.36, -0.52 + k.idle(5, 0) * 0.03], [-0.56, -0.4], [-0.34, 0.02]], 2), k.glace)
      B([[-0.1, -0.1], [0.18, -0.06], [0.25, 0.1], [0.2, 0.24], [0.02, 0.32], [-0.16, 0.26]], k.lt, !grand)
      L([[0.06, 0.2], [0.18 + p, 0.28], [0.12 + p, pied(1)], [0.25 + p, pied(1)]], k.dk, 0.095)
      const h = joie ? -0.14 : 0
      const elytre = lisse([[0.06, -0.14], [-0.24, -0.16 + h], [-0.42 + fremit, 0 + h], [-0.5 + fremit, 0.42 + h * 1.4], [-0.2, 0.28 + h * 0.4], [0.02, 0.04]], 2)
      B(elytre, corps)
      if (grand) g.path([[-0.33, 0.04 + h], [-0.38, 0.14 + h], [-0.4, 0.26 + h]], clair(0, 0.4), 0.025, false)
      reflet(elytre, -0.7, 0.1)
      B([[-0.46, -0.24], [-0.28, -0.25], [-0.1, -0.31], [0.08, -0.31], [0.22, -0.22], [0.26, -0.04], [0.1, 0.06], [-0.1, 0.08], [-0.32, -0.04]], k.c)
      if (det) g.path([[-0.35, -0.095], [-0.1, 0.03], [0.1, 0.01], [0.22, -0.06]], k.or, grand ? 0.028 : 0.04, false)
      B([[0.12, -0.13], [0.3, -0.15], [0.44, -0.03], [0.43, 0.05], [0.31, 0.15], [0.2, 0.13], [0.12, 0.04]], k.c)
      // De profil, elle part du front, se cabre et plonge vers l'avant.
      B([[0.12, -0.1], [0.1, -0.27], [0.14, -0.44], [0.22, -0.56], [0.34, -0.65], [0.31, -0.53], [0.4, -0.49], [0.57, -0.51], [0.44, -0.41], [0.29, -0.39], [0.25, -0.33], [0.37, -0.31], [0.28, -0.22], [0.39, -0.06]], k.c)
      if (det) { g.poly([[0.27, -0.598], [0.34, -0.65], [0.322, -0.578]], k.or); g.poly([[0.49, -0.5], [0.57, -0.51], [0.505, -0.46]], k.or) }
      g.poly([[0.17, -0.04], [0.41, -0.03], [0.43, 0.045], [0.19, 0.06]], N)
      if (grand) g.path([[0.15, -0.24], [0.17, -0.37], [0.23, -0.5]], clair(-0.4, 0.45), 0.024, false)
      k.E(0.34, 0.015, 0.055, 0, { fixe: true, fin: 0.5, lueur: AMBRE, trait: AMBRE })
      const bx = joie ? 0.4 : triste ? 0.2 : 0.34, by = joie ? -0.1 : triste ? 0.33 : 0.22
      L([[-0.04, 0.06], [joie ? 0.2 : 0.08, 0.19], [bx, by]], k.c, 0.1)
      if (det) griffe(bx, by, joie ? -1.2 : triste ? 1.5 : 0)
      return
    }

    // Ailes de joie, derrière tout ; elles battent plus vite que l'œil ne suit.
    if (joie) for (let j = -1; j < 2; j += 2) {
      const v = k.idle(5, j) * 0.03
      B([[j * 0.1, 0.02], [j * 0.4, 0.06 + v], [j * 0.64, 0.02 + v], [j * 0.6, 0.18 + v], [j * 0.44, 0.3 + v], [j * 0.1, 0.24]], k.glace)
      if (grand) g.path([[j * 0.2, 0.14], [j * 0.44, 0.15 + v], [j * 0.58, 0.07 + v]], W, 0.016, false)
    }
    // Jambes d'un seul trait : genoux dehors, pointes écartées.
    L([[-0.33, pied(-1)], [-0.23, pied(-1)], [-0.26, 0.27], [-0.1, 0.16], [0.1, 0.16], [0.26, 0.27], [0.23, pied(1)], [0.33, pied(1)]], k.dk, grand ? 0.085 : 0.11, !grand)
    const ax = joie ? 0.5 : triste ? 0.36 : 0.47, ay = joie ? -0.32 : triste ? 0.31 : 0.2, o = joie ? 0.1 : 0
    if (!dos) {
      B(M([[0.06, -0.06], [0.24, -0.02], [0.27 + o + fremit, 0.12], [0.24 + o * 1.3, 0.25], [0.17 + o * 1.8 + fremit, 0.35], [0.08, 0.27], [0, 0.27]]), corps)
      B(M([[0, 0.02], [0.15, 0.03], [0.165, 0.17], [0.11, 0.28], [0, 0.34]]), k.lt, !grand)
    }
    L([[-ax, ay], [joie ? -0.55 : -0.48, joie ? -0.02 : 0.1], [-0.3, -0.03], [0.3, -0.03], [joie ? 0.55 : 0.48, joie ? -0.02 : 0.1], [ax, ay]], k.c, 0.1)
    if (det) for (let j = -1; j < 2; j += 2) griffe(j * ax, ay, joie ? -1.57 : 1.57 + j * 0.15)
    if (dos) {
      const c = M([[0, -0.1], [0.26, -0.08], [0.3 + o + fremit, 0.1], [0.26 + o, 0.24], [0.14 + o + fremit, 0.37], [0.025 + o, 0.28]])
      B(c, corps)
      if (det) g.line(0, -0.1, 0, 0.3, k.e, grand ? 0.02 : 0.035)
      if (grand) for (let j = -1; j < 2; j += 2) g.path([[j * 0.12, 0.08], [j * 0.17, 0.17], [j * 0.12, 0.28]], k.dk, 0.017, false)
      reflet(c, -0.6, 0.6)
    }
    const dome = M([[0, -0.23], [0.15, -0.22], [0.3, -0.18], [0.41, -0.1], [0.54, -0.1], [0.47, 0.03], [0.38, 0.08], [0.22, 0.02], [0, 0.08]])
    B(dome, k.c)
    if (det) g.path([[-0.46, -0.01], [-0.37, 0.035], [-0.22, -0.025], [0, 0.035], [0.22, -0.025], [0.37, 0.035], [0.46, -0.01]], k.or, grand ? 0.028 : 0.04, false)
    reflet(dome, -0.8, 0.6)
    B(M([[0, -0.45], [0.12, -0.505], [0.34, -0.64], [0.23, -0.45], [0.07, -0.37], [0.08, -0.32], [0.19, -0.345], [0.11, -0.24], [0.17, dos ? -0.12 : -0.05]]), k.c)
    if (det) for (let j = -1; j < 2; j += 2) g.poly([[j * 0.27, -0.597], [j * 0.34, -0.64], [j * 0.303, -0.576]], k.or)
    if (dos) { if (grand) g.line(-0.13, -0.17, 0.13, -0.17, k.or, 0.028); return }
    B(M([[0.03, -0.1], [0.12, -0.11], [0.21, -0.03], [0.17, 0.1], [0.08, 0.19], [0, 0.14]]), k.c)
    g.poly(M([[0, 0.025], [0.2, -0.04], [0.165, 0.095], [0, 0.11]]), N)
    if (grand) g.path([[-0.21, -0.51], [-0.09, -0.44], [-0.04, -0.37], [-0.06, -0.23]], clair(-0.4, 0.45), 0.024, false)
    k.bouche(0, 0.115, 0.09)
    k.E(0, 0.05, 0.055, 0.1, { fin: joie ? 0.25 : 0.55, lueur: AMBRE, trait: AMBRE })
  }
})
  })()
  ;(function () {
// Crapouille : petite grenouille pataude, large et ras du sol, deux bosses à yeux, une gorge pâle qui se gonfle.
SKIN('crapouille', {
  haut: -0.36, ventre: 0.28, tilt: 0.08, ombre: 0.5,
  dessine(k) {
    const { g, w, sd, dos, P } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', big = k.det > 1
    const q = Math.abs(w) * 0.04 + (triste ? 0.04 : 0), souffle = k.idle(0.5, 0) * 0.02
    if (sd) {
      // Profil : cuisse repliée derrière, museau vers la droite, un seul œil, la main qui avance.
      k.O(-0.33 + w * 0.06, 0.375, 0.17, 0.045, k.dk)
      k.L([[0.24, 0.22], [0.26 - w * 0.07, 0.35], [0.38 - w * 0.07, 0.375]], k.dk, 0.08)
      const corps = k.lisse([[-0.5, 0.2 + q], [-0.42, 0.02], [-0.1, -0.1 + q], [0.3, -0.06 + q], [0.53, 0.08 + q], [0.44, 0.27], [0.1, 0.37], [-0.36, 0.37]], 2)
      k.U(() => { k.O(0.13, -0.11 + q, 0.17, 0.17, k.c); k.B(corps, k.c) })
      g.ellipse(0.26, 0.25, 0.19 + souffle, 0.09 + souffle, k.lt)
      k.O(-0.28, 0.22, 0.18, 0.15, k.c)
      if (big) {
        for (const p of [[-0.1, 0.02, 0.04], [-0.24, 0.0, 0.028], [-0.31, 0.2, 0.035], [-0.2, 0.25, 0.025]]) g.circle(p[0], p[1] + q, p[2], k.dk)
        g.circle(0.42, 0.03 + q, 0.016, k.e)
      }
      k.E(0.16, -0.12 + q, 0.115, 0)
      g.path(k.A(0.36, 0.08 + q, 0.14, 0.05, 0.05 * P, 0.95 * P, 6), k.e, big ? 0.022 : 0.032, false)
      return
    }
    const mains = [-1, 1]
    // Cuisses repliées, pieds palmés.
    for (const j of mains) {
      if (big) k.O(j * 0.4, 0.23, 0.13, 0.15, k.c)
      k.O(j * 0.4, 0.37 - Math.max(0, j * w) * 0.06, 0.13, 0.05, k.dk)
    }
    // Joie : deux petits bras courts, paumes ouvertes à trois doigts.
    if (joie && !dos) {
      const v = k.idle(2, 0) * 0.03, peau = k.ton(0.1)
      for (const j of mains) {
        const x = j * 0.47, y = -0.3 + v * j
        k.U(() => {
          k.L([[j * 0.36, 0.12], [j * 0.46, -0.04], [x, y]], peau, 0.09)
          if (big) for (const d of [-0.085, 0, 0.085]) k.L([[x, y], [x + d, y - 0.1 + Math.abs(d) * 0.6]], peau, 0.055)
        })
      }
    }
    k.U(() => { for (const j of mains) k.O(j * 0.21, q - 0.12, 0.165, 0.165, k.c); k.O(0, 0.16 + q, 0.43, 0.24 - q, k.c) })
    if (dos) {
      for (const p of [[-0.2, 0.08, 0.055], [0.03, 0.0, 0.04], [0.22, 0.13, 0.06], [-0.04, 0.2, 0.045], [-0.28, 0.24, 0.03]]) g.circle(p[0], p[1] + q, p[2], k.dk)
      return
    }
    g.ellipse(0, 0.29, 0.26 + souffle, 0.1 + souffle, k.lt)
    if (big) {
      for (const j of mains) {
        if (!joie) k.O(j * 0.17, 0.385 - Math.max(0, -j * w) * 0.06, 0.085, 0.035, k.c)
        g.circle(j * 0.035, 0.02 + q, 0.014, k.e)
        g.ellipse(j * 0.32, 0.12 + q, 0.055, 0.035, k.lt)
      }
    }
    k.E(0, q - 0.13, 0.115, 0.21, true)
    if (joie) k.bouche(0, 0.09, 0.34)
    else if (triste) k.bouche(0, 0.12 + q, 0.26)
    else {
      // Le bout de la langue, oublié dehors.
      if (big) { g.ellipse(0.12, 0.15 + q, 0.08, 0.085, k.e); g.ellipse(0.12, 0.15 + q, 0.056, 0.062, k.mix(k.rouge, k.W, 0.5)) }
      g.path(k.A(0, 0.06 + q, 0.25, 0.07, 0.05 * P, 0.95 * P, 8), k.e, big ? 0.022 : 0.032, false)
    }
  }
})
  })()
  ;(function () {
// Drakkaron : dragon royal, ailes déployées, grandes cornes, diadème, griffes et ailes ourlées d'or, la forge au fond de la gueule.
const en = (p, t, i) => (1 - t) * (1 - t) * p[i] + 2 * t * (1 - t) * p[2 + i] + t * t * p[4 + i]
// Corne ou queue : courbe du second degré p (x0, y0, x1, y1, x2, y2), large de l à la base et nulle au bout, depuis t = de.
function corne(p, l, de, n) {
  const a = [], b = []
  for (let i = 0; i <= n; i++) {
    const t = de + (1 - de) * i / n, x = en(p, t, 0), y = en(p, t, 1), s = Math.min(1, t + 0.02), r = s - 0.02
    const dx = en(p, s, 0) - en(p, r, 0), dy = en(p, s, 1) - en(p, r, 1), q = l / 2 * Math.pow(1 - t, 0.7) / (Math.sqrt(dx * dx + dy * dy) || 1)
    a.push([x - dy * q, y + dx * q])
    if (i < n) b.push([x + dy * q, y - dx * q])
  }
  return a.concat(b.reverse())
}
// Aile droite : épaule, poignet, trois doigts, et entre eux la toile creusée. Tourne autour de l'épaule, à l'échelle q.
// Le bras de l'aile se creuse entre l'épaule et le poignet : le fond qu'on voit là détache la tête et donne l'envergure.
const AILE = [[0.1, -0.04], [0.28, -0.1], [0.37, -0.28], [0.42, -0.61], [0.5, -0.52], [0.57, -0.36], [0.47, -0.29], [0.46, -0.18], [0.56, -0.04], [0.43, -0.04], [0.4, 0.05], [0.45, 0.2], [0.29, 0.1], [0.14, 0.12]]
function tourne(pts, a, q) {
  const c = Math.cos(a) * q, s = Math.sin(a) * q
  return pts.map((p) => [Math.min(0.555, 0.12 + (p[0] - 0.12) * c - p[1] * s), (p[0] - 0.12) * s + p[1] * c])
}

SKIN('drakkaron', {
  haut: -0.46, ventre: 0.16, tilt: 0.05, ombre: 0.42,
  dessine(k) {
    const { g, w, B, M } = k, grand = k.det > 1, joie = k.pose === 'joie', triste = k.pose === 'triste'
    const n = grand ? 8 : 4, q = k.idle(0.5, 0), braise = 0.5 + k.idle(0.7, 1) * 0.5
    const ang = triste ? 0.85 : (joie ? -0.08 + k.idle(1.8, 0) * 0.1 : q * 0.035), ech = triste ? 0.82 : 1
    // Aile ourlée d'or à toutes les tailles : la même forme, réduite depuis l'épaule, y pose la toile. C'est ce qu'on voit de loin.
    // Sur le terrain la toile n'a qu'un ton, un peu plus sombre que le corps pour l'en détacher ; en grand, elle prend ses doigts.
    // pose dit où la mettre : de face, un miroir ; de profil, un pas de côté.
    const aile = (pose, a) => {
      B(pose(tourne(AILE, a, ech)), k.or)
      B(pose(tourne(AILE, a, ech * 0.87)), grand ? k.c : k.mix(k.ton(-0.1), k.N, 0.2), true)
      if (!grand) return
      g.poly(pose(tourne([[0.17, 0.0], [0.29, -0.06], [0.38, -0.25], [0.415, -0.5], [0.415, -0.2], [0.37, 0.02], [0.27, 0.07], [0.17, 0.09]], a, ech)), k.dk)
    }
    const forge = k.mix(k.rouge, k.feu, braise), bas = joie ? 0.09 : 0.02
    if (k.sd) return profil()
    // Queue enroulée d'un côté, lame d'or au bout.
    const qx = 0.47 + q * 0.02
    const queue = () => {
      B(corne([0.0, 0.3, 0.5, 0.5, qx, 0.24], 0.2, 0, n), k.c, !grand)
      B([[qx, 0.1], [qx + 0.07, 0.2], [qx + 0.01, 0.29], [qx - 0.07, 0.2]], k.or, !grand)
    }
    if (!k.pose) k.braises(0, 0.0, 1.0, 0.55, 3, k.feu)
    // Les deux côtés d'une seule forme : ce qui les relie passe derrière la tête.
    aile(M, ang)
    if (!k.dos) queue()
    // Cornes royales, très écartées, d'une seule forme : leur lien se perd derrière la tête.
    B(M(corne([0.07, -0.34, 0.3, -0.38, 0.28, -0.64], 0.145, 0, n)), k.os)
    // Corps et cuisses d'un seul tenant, pattes griffues.
    const p1 = Math.max(0, w) * 0.07, p2 = Math.max(0, -w) * 0.07
    B([[0.1, -0.16], [0.19, -0.04], [0.17, 0.12], [0.26, 0.22], [0.28, 0.34 - p1], [0.28, 0.41 - p1], [0.07, 0.41 - p1], [0.05, 0.34],
      [-0.05, 0.34], [-0.07, 0.41 - p2], [-0.28, 0.41 - p2], [-0.28, 0.34 - p2], [-0.26, 0.22], [-0.17, 0.12], [-0.19, -0.04], [-0.1, -0.16]], k.c)
    if (!triste) for (let j = -1; j < 2; j += 2) k.dents(j * 0.18 - 0.1, j * 0.18 + 0.1, 0.38 - (j > 0 ? p1 : p2), 0.06, 3, k.or)
    if (k.dos) {
      // De dos : la queue part des reins et passe devant, l'échine porte ses lames d'or jusqu'à la nuque.
      B(corne([-0.02, 0.12, -0.02, 0.5, qx, 0.24], 0.2, 0, n), k.c)
      B([[qx, 0.08], [qx + 0.07, 0.2], [qx + 0.01, 0.29], [qx - 0.07, 0.2]], k.or, !grand)
      B(M([[0.055, -0.46], [0.14, -0.42], [0.185, -0.33], [0.25, -0.21], [0.14, -0.2], [0.06, -0.12]]), k.c)
      if (!grand) g.poly(M([[0, -0.46], [0.06, -0.34], [0.03, -0.34], [0.065, -0.18], [0.03, -0.18], [0.06, -0.02], [0.03, -0.02], [0.04, 0.12], [0, 0.18]]), k.or)
      if (grand) for (let i = 4; i >= 0; i--) { const y = -0.4 + i * 0.125, l = 0.07 - Math.abs(i - 1.5) * 0.012; B([[0, y - 0.07], [l, y + 0.05], [0, y + 0.03], [-l, y + 0.05]], k.or) }
      return
    }
    // Plastron clair ourlé d'or ; le numéro de place se lit au-dessus du trait.
    B(k.lisse(M([[0.06, -0.12], [0.12, 0.0], [0.11, 0.2], [0.04, 0.33]]), 1), k.lt, true)
    // Bras griffus.
    if (grand) for (let j = -1; j < 2; j += 2) {
      const x = j * (joie ? 0.35 : 0.32), h = joie ? -0.14 : triste ? 0.2 : 0.14, d = joie ? -0.09 : 0.09
      k.L([[j * 0.17, -0.03], [j * 0.29, 0.0], [x, h]], k.c, 0.075)
      g.poly([[x - 0.05, h], [x - 0.045, h + d], [x - 0.015, h + d * 0.4], [x, h + d * 1.15], [x + 0.015, h + d * 0.4], [x + 0.045, h + d], [x + 0.05, h]], k.or)
    }
    // Gueule : la forge s'y voit, plus vive à chaque souffle.
    B(M([[0.09, -0.16], [0.09, -0.04 + bas], [0.045, 0.01 + bas]]), k.c, !grand)
    g.poly(M([[0.08, -0.12], [0.07, -0.05 + bas], [0.035, -0.02 + bas]]), forge)
    if (joie) g.poly(M([[0.05, -0.1], [0.045, -0.05 + bas], [0.02, -0.03 + bas]]), k.feu2)
    // Tête : front large, joues en pointe, museau.
    B(M([[0.055, -0.46], [0.14, -0.42], [0.185, -0.33], [0.25, -0.21], [0.16, -0.2], [0.115, -0.09], [0.045, -0.06]]), k.c)
    // Les deux crocs en une forme : leur pont se perd dans le contour du museau.
    if (grand) g.poly(M([[0.035, -0.07], [0.07, -0.005], [0.105, -0.09]]), k.os)
    g.poly(M([[0.025, -0.24], [0.18, -0.345], [0.17, -0.235], [0.07, -0.18]]), k.e)
    k.E(0, -0.262, 0.056, 0.096, { fin: 0.8, lueur: k.feu2 })
    // Arcade basse : elle coupe l'œil en amande.
    if (grand && !triste) g.poly(M([[0, -0.235], [0.03, -0.25], [0.17, -0.325], [0.18, -0.365], [0.02, -0.31]]), k.e)
    if (!grand) g.poly([[-0.14, -0.44], [-0.06, -0.41], [0, -0.51], [0.06, -0.41], [0.14, -0.44], [0.06, -0.34], [-0.06, -0.34]], k.or)
    else {
      if (!triste) for (let j = -1; j < 2; j += 2) g.ellipse(j * 0.045, -0.115, 0.018, 0.013, k.N)
      // Diadème et rubis.
      B([[-0.14, -0.44], [-0.065, -0.41], [0, -0.5], [0.065, -0.41], [0.14, -0.44], [0.09, -0.355], [0, -0.285], [-0.09, -0.355]], k.or)
      g.poly([[0, -0.44], [0.03, -0.39], [0, -0.33], [-0.03, -0.39]], k.rouge)
    }

    // Profil : il avance dressé, cou tendu, aile haute dans le dos, queue en fouet.
    function profil() {
      const d = (l) => l.map((p) => [0.04 - p[0], p[1] + 0.02]), s = w * 0.08, a = triste ? ang : ang - 0.2
      B(corne([-0.08, 0.2, -0.46, 0.52, -0.49, 0.16], 0.22, 0, n), k.c)
      B([[-0.49, -0.02], [-0.42, 0.1], [-0.48, 0.2], [-0.55, 0.1]], k.or, !grand)
      k.R(0.02 - s, 0.28, 0.2 - s, 0.41, k.dk, 0.03, !grand)
      if (grand) g.poly([[0.04, -0.4], [-0.06, -0.36], [0.02, -0.29], [-0.09, -0.24], [0.0, -0.18], [-0.12, -0.12], [0.0, -0.06], [0.1, -0.2]], k.or)
      B(k.lisse([[0.02, -0.38], [0.22, -0.3], [0.2, -0.12], [0.28, 0.02], [0.26, 0.2], [0.14, 0.32], [-0.1, 0.35], [-0.22, 0.26], [-0.2, 0.1], [-0.06, -0.04], [0.0, -0.2]], 2), k.c)
      if (grand) B([[0.18, -0.14], [0.255, 0.02], [0.24, 0.18], [0.15, 0.29], [0.13, 0.16], [0.15, 0.0]], k.lt, true)
      // Cuisse et patte proches, griffes d'or.
      B([[-0.16, 0.14], [0.0, 0.12], [0.08, 0.24], [0.05 + s, 0.33], [0.16 + s, 0.35], [0.17 + s, 0.41], [-0.08 + s, 0.41], [-0.16, 0.28]], k.c, !grand)
      k.dents(0.04 + s, 0.18 + s, 0.37, 0.06, 3, k.or)
      if (grand) {
        const h = joie ? -0.02 : 0.12
        k.L([[0.13, 0.0], [0.2, 0.08], [0.3, h]], k.c, 0.075)
        g.poly([[0.27, h - 0.05], [0.37, h - 0.03], [0.33, h], [0.39, h + 0.02], [0.33, h + 0.03], [0.36, h + 0.07], [0.27, h + 0.05]], k.or)
      }
      aile(d, a)
      const c = [0.14, -0.38, -0.02, -0.42, -0.02, -0.63]
      if (grand) B(corne([0.12, -0.26, 0.0, -0.24, -0.06, -0.33], 0.08, 0, 4), k.os)
      B([[0.14, -0.22], [0.45, -0.16 + bas], [0.42, -0.1 + bas], [0.2, -0.1]], k.c, !grand)
      g.poly([[0.2, -0.24], [0.45, -0.24], [0.43, -0.15 + bas], [0.2, -0.14]], forge)
      if (grand) k.flamme(0.4, -0.155 + bas / 2, 0.12, 0.17 + braise * 0.03, 1.45)
      B([[0.05, -0.38], [0.13, -0.46], [0.25, -0.43], [0.33, -0.33], [0.46, -0.31], [0.5, -0.25], [0.48, -0.2], [0.27, -0.2], [0.18, -0.14], [0.02, -0.17], [0.09, -0.27]], k.c)
      B(corne(c, 0.14, 0, n), k.os)
      g.poly([[0.16, -0.36], [0.33, -0.3], [0.31, -0.24], [0.2, -0.25]], k.e)
      k.E(0.24, -0.28, 0.05, 0, { fixe: true, fin: 0.8, lueur: k.feu2 })
      if (!grand) g.poly([[0.07, -0.4], [0.16, -0.42], [0.24, -0.53], [0.27, -0.42], [0.34, -0.35], [0.2, -0.35]], k.or)
      else {
        k.dents(0.38, 0.47, -0.21, 0.07, 1)
        g.ellipse(0.455, -0.265, 0.018, 0.013, k.N)
        B([[0.1, -0.4], [0.17, -0.42], [0.24, -0.5], [0.27, -0.42], [0.33, -0.36], [0.22, -0.36]], k.or)
        g.circle(0.235, -0.415, 0.026, k.rouge)
      }
    }
  }
})
  })()
  ;(function () {
// Encrine : pieuvre élégante et maligne, grosse tête bulbeuse rejetée en arrière comme une coiffure, six tentacules en
// volutes, regard en coin sous des paupières lourdes. Un tentacule levé tient une goutte d'encre, sa seule parure.
// Tentacule : ruban effilé le long d'une courbe passant par ctrl, bout rond. Un seul polygone, donc une seule ombre.
const TENTACULE = (ctrl, l0, l1, pas) => {
  const axe = [], n = ctrl.length - 1
  for (let i = 0; i < n; i++) {
    const a = ctrl[Math.max(0, i - 1)], b = ctrl[i], c = ctrl[i + 1], d = ctrl[Math.min(n, i + 2)]
    for (let j = 0; j < pas; j++) {
      const f = j / pas, f2 = f * f, f3 = f2 * f, h = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f3)
      axe.push([h(0), h(1)])
    }
  }
  axe.push(ctrl[n])
  const g = [], r = [], m = axe.length - 1
  for (let i = 0; i <= m; i++) {
    const p = axe[Math.max(0, i - 1)], q = axe[Math.min(m, i + 1)], dx = q[0] - p[0], dy = q[1] - p[1], s = Math.hypot(dx, dy) || 1
    const e = (l0 + (l1 - l0) * i / m) / 2, x = -dy / s * e, y = dx / s * e
    g.push([axe[i][0] + x, axe[i][1] + y])
    r.push([axe[i][0] - x, axe[i][1] - y])
    if (i === m) g.push([axe[i][0] + dx / s * e, axe[i][1] + dy / s * e])
  }
  return g.concat(r.reverse())
}
SKIN('encrine', {
  haut: -0.44, ventre: 0.13, tilt: 0.05,
  dessine(k) {
    const { g, sd, dos, B, det, P } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', fin = det > 1
    const cote = dos ? -1 : 1, n = fin ? 5 : 2, loin = k.mix(k.c, k.N, 0.3)
    // Chaque tentacule ondule à son tour ; en marche, l'onde suit le pas. Seule la pointe bouge, jamais sous le sol.
    // NOTE 2026-12-24 (E53) : sur le terrain, au repos seul le tentacule levé ondule, et un pas remplace cette onde ; les deux mêlés
    // ne repassaient jamais par la même pose, et aucun tracé ne se gardait (cinq fois le coût des autres Skins).
    const onde = (i) => (!fin && (i || k.marche) ? 0 : k.idle(0.45, i * 1.1) * 0.025) + (k.marche ? Math.sin(k.pas + i * 1.6) * 0.05 : 0)
    const bras = (j, pts, l0, l1, col, i) => {
      const v = onde(i), m = pts.length - 1
      B(TENTACULE(pts.map((p, q) => [j * p[0], Math.min(p[1] + v * q / m, p[1] > 0.3 ? p[1] : 1)]), l0, l1, n), col)
    }
    // Les deux du fond : une volute, et l'autre levé haut, le bout recourbé d'où perle la goutte.
    const leve = [[0.08, 0.08], [0.3, 0.12], [0.41, -0.04], [0.38, -0.22], [0.45, -0.33], [0.52, -0.25]]
    const volute = [[0.08, 0.08], [0.3, 0.12], [0.47, 0.02], [0.46, -0.12], [0.36, -0.12]]
    const fete = [[0.08, 0.06], [0.32, 0.06], [0.44, -0.14], [0.4, -0.34], [0.46, -0.46], [0.52, -0.38]]
    const pend = [[0.08, 0.08], [0.32, 0.06], [0.45, 0.18], [0.5, 0.33]]
    bras(cote, triste ? pend : joie ? fete : leve, 0.15, 0.055, loin, 0)
    bras(-cote, triste ? pend : joie ? fete : volute, 0.15, 0.055, loin, 1)
    if (det && !triste) {
      // La goutte gonfle et se retient, sans jamais tomber : sur une image fixe, elle est toujours là.
      const q = 0.047 + k.idle(0.3, 1) * 0.006, x = 0.505 * cote, y = (joie ? -0.25 : -0.12) + onde(0) + q * 0.5
      g.poly(k.A(x, y, q, q, -0.15 * P, 1.15 * P, fin ? 12 : 6, [[x, y - q * 2.4]]), k.soot ? k.lt : '#8f7dff')
      if (fin) for (const p of joie ? [[0.41, 0], [0.42, -0.12], [0.395, -0.23]] : [[0.37, 0.05], [0.385, -0.05], [0.37, -0.15]]) g.circle(p[0] * cote, p[1] + onde(0) * 0.5, 0.02, k.lt)
    }
    // Les quatre de devant portent le corps. Ceux du milieu partagent son contour : la robe coule d'un seul jet.
    for (let j = -1; j < 2; j += 2) bras(j, triste ? [[0.12, 0.12], [0.24, 0.27], [0.36, 0.34], [0.5, 0.35]] : [[0.12, 0.12], [0.24, 0.27], [0.4, 0.32], [0.505, 0.24], [0.43, 0.17]], 0.17, 0.06, k.c, 2 + j)
    // La tête : un bulbe rejeté en arrière, du côté opposé au regard ; triste, il retombe ; en joie, il se redresse et laisse
    // voir les deux bras levés.
    const s = (fin ? k.idle(0.45, 2) * 0.012 : 0) + (triste ? 0.12 : 0), r = sd ? 0.05 : 0, recul = (x) => x * cote * (joie && x < 0 ? 0.72 : 1)
    const tete = k.lisse([[-0.17, 0.24], [-0.2, 0.02], [-0.27 - r, -0.12 + s * 0.6], [-0.45 - r, -0.24 + s], [-0.53 - r * 0.6, -0.46 + s], [-0.34 - r, -0.62 + s], [-0.02 - r, -0.62 + s], [0.27 - r, -0.5 + s], [0.34 - r * 0.6, -0.26 + s * 0.6], [0.25, -0.05], [0.17, 0.24]].map((p) => [recul(p[0]), p[1]]), fin ? 2 : 1)
    k.U(() => {
      B(tete, k.c)
      for (let j = -1; j < 2; j += 2) bras(j, triste ? [[0.085, 0.14], [0.1, 0.28], [0.21, 0.36]] : [[0.085, 0.14], [0.075, 0.28], [0.17, 0.36], [0.27, 0.31], [0.22, 0.25]], 0.17, 0.055, k.c, 4 + j)
    })
    if (fin) {
      g.ellipse(recul(-0.33 - r), -0.44 + s, 0.075, 0.05, k.lt)
      g.circle(recul(-0.18 - r), -0.52 + s, 0.032, k.lt)
    }
    if (dos) return
    const ex = sd ? 0.12 : 0.02, ey = -0.17, R = 0.11, gap = sd ? 0.1 : 0.13
    if (triste || k.soot || (k.t + k.seed * 0.7) % 3.4 < 0.12) k.E(ex, ey, R, gap, { trait: k.e, fixe: true })
    else for (let j = -1; j < 2; j += 2) {
      // Paupières lourdes qui plongent vers le milieu, l'une plus haute que l'autre : c'est le regard en coin.
      // NOTE 2026-12-24 (E53, relecture) : les deux plongent (l'une montait), sans quoi elle paraissait plus douce que ses voisins
      // de l'étage Féroce. Œil blanc gardé : en ambre, il se perdait sur la couleur Citron à la taille du terrain.
      const x = ex + j * gap, a = joie ? 0.15 * j : j > 0 ? 0.55 : -0.5, ly = ey - R * (joie ? 0.65 : j > 0 ? 0.32 : 0.14)
      const sous = (q) => k.coupe(q, a, 1, a * x + ly), oeil = k.A(x, ey, R, R * 1.15, 0, 1.9 * P, fin ? 19 : 11)
      if (fin) g.poly(k.A(x, ey, R * 1.1, R * 1.26, 0, 1.9 * P, 19), k.mix(k.ton(ey - 0.1), k.N, 0.4))
      g.poly(sous(oeil), k.W)
      g.poly(sous(k.A(x + R * 0.38, ey + 0.025, R * 0.52, R * 0.6, 0, 1.8 * P, 9)), k.N)
    }
    if (joie || triste) k.bouche(ex - (sd ? 0.08 : 0), 0.0, 0.18)
    else if (det) g.path([[ex - 0.07, 0.015], [ex + 0.02, 0.035], [ex + 0.09, 0.015], [ex + 0.13, -0.035]], k.N, 0.03, false)
  }
})
  })()
  ;(function () {
// Faucheval : chevalier sans visage. Heaume fendu sur le vide, où veillent deux lueurs qui fument ; bois de cerf ; grande
// cape déchirée ; longue épée à rune. Au repos : cape qui ondule, regard qui fume, rune qui court, feux follets.
SKIN('faucheval', {
  haut: -0.4, ventre: 0.11, tilt: 0.04, ombre: 0.42,
  dessine(k) {
    const { g, sd, dos, w, det, B, L, M, N, W, P } = k, joie = k.pose === 'joie', triste = k.pose === 'triste'
    const grand = det > 1, SPECTRE = k.soot ? k.fer : '#8dfbe4'
    const pied = (s) => 0.4 - Math.max(0, s * w) * 0.08
    const vent = (i) => k.idle(0.45, i * 1.3) * 0.018

    // Épée : garde en (x, y), lame de longueur l tournée de rot (0 : pointe en bas).
    const epee = (x, y, l, rot) => {
      const ca = Math.cos(rot), sa = Math.sin(rot), q = (pts) => pts.map((p) => [x + p[0] * ca - p[1] * sa, y + p[0] * sa + p[1] * ca])
      B(q([[-0.055, 0], [0.055, 0], [0.05, l - 0.1], [0, l], [-0.05, l - 0.1]]), k.fer)
      if (grand) {
        const v = 0.05 + (l - 0.22) * k.tour(0.4, 0.2)
        g.poly(q([[0, 0], [0.055, 0], [0.05, l - 0.1], [0, l]]), k.mix(k.fer, W, 0.5))
        g.path(q([[0, v], [0, v + 0.09]]), SPECTRE, 0.026, false)
        L(q([[0, 0], [0, -0.13]]), k.or, 0.04)
      }
      L(q([[-0.12, -0.01], [0.12, -0.01]]), k.or, 0.05, !grand)
    }
    // Feu follet : il monte du bas de la cape en s'éteignant.
    const follet = (x, y, ph) => {
      const v = k.tour(0.3, ph + 0.15), q = Math.sin(v * P)
      if (grand && !k.soot && q > 0.15) k.flamme(x + k.idle(0.6, ph * 6) * 0.02, y - v * 0.24, 0.085 * q, 0.15 * q, 0, SPECTRE, W)
    }
    // Le regard : deux entailles de lumière, sans pupille ni paupière ; en grand, elles fument vers l'arrière.
    const regard = (x, y, gap) => {
      const r = 0.05 * (1 + k.idle(0.4, 0) * 0.12)
      for (let j = gap ? -1 : 1; j < 2; j += 2) {
        const c = x + j * gap, s = gap ? j : -1
        if (k.soot) { g.line(c - r, y, c + r, y, SPECTRE, 0.025); continue }
        if (grand && !triste) k.flamme(c + s * r * 0.8, y, 0.055, joie ? 0.22 : 0.15, s * 0.95, k.mix(SPECTRE, k.c, 0.35), SPECTRE)
        g.poly(triste ? [[c - s * r, y - r * 0.5], [c + s * r * 1.3, y + r * 0.6], [c - s * r * 0.9, y + r * 0.5]]
          : [[c - s * r * 1.2, y + r * 0.6], [c - s * r * 0.4, y - r * 0.2], [c + s * r * 1.5, y - r * (joie ? 1.3 : 0.9)], [c + s * r, y + r * 0.6]], SPECTRE)
      }
      // Même le vide pleure : une larme de lumière.
      if (triste && det) g.path([[x - gap - 0.01, y + 0.07], [x - gap - 0.015, y + 0.11 + 0.04 * k.tour(0.6, 0)]], SPECTRE, 0.035, false)
    }

    if (sd) {
      follet(-0.46, 0.08, 0)
      const p = w * 0.13, f = Math.abs(w) * 0.05 + (joie ? 0.05 : 0), bas = triste ? 0.3 : 0
      L([[0.03 - p, pied(-1)], [-0.07 - p, pied(-1)], [-0.06, 0.2], [0.06, 0.2], [0.05 + p, pied(1)], [0.15 + p, pied(1)]], k.dk, 0.1)
      if (!joie) epee(0.43, triste ? 0.1 : 0, triste ? 0.36 : 0.42, triste ? -0.35 : 0)
      B([[-0.1, -0.12], [0.16, -0.12], [0.22, 0.06], [0.15, 0.2], [0.19, 0.32], [-0.1, 0.3]], k.fer)
      B([[0.1, -0.18], [-0.1, -0.2], [-0.28, -0.04 - f], [-0.42 - f, 0.14 - f + vent(1)], [-0.55, 0.32 - f + vent(2)], [-0.43, 0.29 + vent(3)], [-0.4, 0.4 + vent(4)], [-0.29, 0.31], [-0.2, 0.41], [-0.1, 0.31], [-0.02, 0.36], [0.02, 0.1]], k.c)
      if (grand) g.path([[-0.12, 0.04], [-0.22, 0.16], [-0.33, 0.27]], k.dk, 0.018, false)
      if (joie) epee(0.42, -0.08, 0.46, P + 0.12)
      L(joie ? [[0.02, -0.02], [0.24, 0.02], [0.42, -0.08]] : [[0.02, -0.02], [0.18, 0.1], [0.42, triste ? 0.1 : 0]], k.dk, 0.09)
      B([[-0.2, -0.1], [0, -0.18], [0.14, -0.13], [0.2, 0], [0.04, 0.1], [-0.17, 0.04]], k.c)
      if (det) g.path([[-0.15, 0.01], [0.03, 0.06], [0.16, -0.01]], k.or, grand ? 0.026 : 0.035, false)
      const bois = (l) => B(l.map((q) => [q[0], q[1] - q[0] * bas]), k.os)
      if (grand) bois([[0.1, -0.36], [0.19, -0.47], [0.17, -0.6], [0.25, -0.49], [0.4, -0.57], [0.29, -0.43], [0.2, -0.34]])
      B([[-0.08, -0.32], [0.01, -0.43], [0.15, -0.46], [0.27, -0.38], [0.32, -0.27], [0.4, -0.12], [0.3, 0.01], [0.13, 0], [-0.05, -0.08]], k.c)
      bois([[0.12, -0.31], [-0.04, -0.3], [-0.24, -0.35], [-0.38, -0.42], [-0.49, -0.6], [-0.36, -0.52], [-0.28, -0.47], [-0.3, -0.64], [-0.2, -0.45], [-0.12, -0.42], [-0.12, -0.6], [-0.03, -0.41], [0.08, -0.38]])
      g.poly([[0.1, -0.24], [0.32, -0.265], [0.36, -0.19], [0.31, -0.13], [0.3, -0.03], [0.24, -0.13], [0.11, -0.15]], N)
      regard(0.25, -0.195, 0)
      return
    }

    follet(-0.5, 0.16, 0)
    follet(0.51, -0.02, 0.5)
    L([[-0.18, pied(-1)], [-0.11, pied(-1)], [-0.09, 0.2], [0.09, 0.2], [0.11, pied(1)], [0.18, pied(1)]], k.dk, 0.1)
    const large = joie ? 1.08 : triste ? 0.86 : 1
    const cape = [[0, -0.2], [0.22, -0.18], [0.34, -0.04], [0.42, 0.14], [0.51, 0.31 + vent(4)], [0.4, 0.27], [0.38, 0.4 + vent(3)], [0.28, 0.31], [0.22, 0.41 + vent(2)], [0.14, 0.31], [0.07, 0.38 + vent(1)], [0, 0.3]]
    // Les deux bois d'un seul tenant, le raccord caché derrière le heaume.
    const bas = triste ? 0.3 : 0
    const bois = () => B(M([[0.08, -0.38], [0.145, -0.41], [0.17, -0.6], [0.225, -0.43], [0.3, -0.45], [0.35, -0.66], [0.39, -0.465], [0.46, -0.52], [0.55, -0.63], [0.52, -0.48], [0.44, -0.4], [0.3, -0.36], [0.1, -0.29]].map((q) => [q[0], q[1] + q[0] * bas])), k.os)
    if (dos) bois()
    B(M(cape.map((q) => [q[0] * large, q[1]])), k.c)
    if (dos) {
      if (grand) for (let j = -1; j < 2; j += 2) g.path([[j * 0.17, 0.04], [j * 0.23, 0.16], [j * 0.23, 0.28]], k.dk, 0.018, false)
      if (det) g.path([[-0.27, -0.08], [-0.16, 0], [0, 0.04], [0.16, 0], [0.27, -0.08]], k.or, grand ? 0.028 : 0.04, false)
      B(M([[0, -0.47], [0.12, -0.42], [0.19, -0.27], [0.18, -0.1], [0, -0.04]]), k.c)
      if (det) g.line(0, -0.43, 0, -0.1, k.or, grand ? 0.026 : 0.035)
      return
    }
    const mx = joie ? 0.5 : 0.42, my = joie ? -0.08 : triste ? 0.14 : 0.02
    if (!joie) epee(mx, my, triste ? 0.32 : 0.4, triste ? 0.45 : 0)
    // Les deux bras d'un trait, sous le plastron.
    L([[joie ? -0.5 : triste ? -0.3 : -0.3, joie ? -0.24 : triste ? 0.24 : 0.16], [joie ? -0.44 : -0.38, joie ? 0 : 0.04], [-0.2, -0.05], [0.2, -0.05], [0.36, joie ? 0.04 : 0.08], [mx, my]], k.dk, 0.09)
    // Plastron clair, où se lit le numéro.
    B(M([[0, -0.12], [0.17, -0.1], [0.19, 0.08], [0.13, 0.2], [0.18, 0.33], [0, 0.27]]), k.fer)
    if (grand) g.poly([[0, -0.1], [-0.17, -0.1], [-0.19, 0.08], [-0.13, 0.2], [0, 0.22]], k.mix(k.fer, W, 0.35))
    B(M([[0, -0.22], [0.3, -0.21], [0.44, -0.09], [0.37, 0.04], [0.22, 0], [0.12, -0.04], [0, -0.04]]), k.c)
    if (det) g.path([[-0.41, -0.06], [-0.35, 0.005], [-0.22, -0.035], [0, -0.07], [0.22, -0.035], [0.35, 0.005], [0.41, -0.06]], k.or, grand ? 0.026 : 0.035, false)
    bois()
    if (joie) epee(mx, my - 0.02, 0.48, P + 0.08)
    B(M([[0, -0.48], [0.12, -0.43], [0.19, -0.27], [0.175, -0.09], [0.08, 0.02], [0, 0.05]]), k.c)
    // Le vide : une fente en T, du front au menton.
    g.poly(M([[0, -0.22], [0.16, -0.28], [0.155, -0.15], [0.05, -0.12], [0.03, 0], [0, 0.01]]), N)
    if (grand) g.line(0, -0.44, 0, -0.24, k.or, 0.03)
    regard(0, -0.195, 0.088)
  }
})
  })()
  ;(function () {
// Fusée : ogive ventrue au nez coiffé d'or, trois ailerons, tuyère d'acier ; sa flamme s'emballe en marche et en joie.
SKIN('fusee', {
  haut: -0.54, ventre: 0.15, tilt: 0.1, ombre: 0.34,
  dessine(k) {
    const { g, P, sd, det, B } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', vite = joie || k.marche, sombre = k.mix(k.c, k.N, 0.42)
    if (triste) { if (det) for (let i = 0; i < 2; i++) g.circle(-0.06 + i * 0.13, 0.4 - i * 0.02, 0.05 - i * 0.012, k.pierre) }
    else if (!k.soot) { k.flamme(0, 0.3, 0.26, vite ? 0.38 : 0.22, P + (sd && k.marche ? 0.35 : 0)); k.braises(0, 0.48, 0.3, 0.12, vite ? 4 : 2) }
    B([[-0.11, 0.24], [0.11, 0.24], [0.14, 0.33], [-0.14, 0.33]], k.fer, det === 1)
    // Ailerons : relevés en joie, repliés en triste.
    const f = joie ? -0.12 : triste ? 0.02 : 0, l = triste ? 0.43 : 0.48
    for (let j = -1; j < 2; j += 2) {
      B([[j * 0.16, -0.08], [j * (l - 0.12), 0.08 + f * 0.7], [j * l, 0.41 + f], [j * 0.32, 0.31 + f * 0.6], [j * 0.14, 0.28]], k.c)
      if (det) g.poly([[j * (l - 0.056), 0.26 + f], [j * l, 0.41 + f], [j * 0.32, 0.31 + f * 0.6]], sombre)
    }
    // Corps : le nez s'affaisse en triste.
    const p = triste ? 0.13 : 0, q = p * 0.5, z = p * 0.4
    const ogive = k.lisse([[p, -0.66 + z], [0.1 + q, -0.5], [0.2, -0.3], [0.245, -0.05], [0.22, 0.16], [0.15, 0.29], [-0.15, 0.29], [-0.22, 0.16], [-0.245, -0.05], [-0.2, -0.3], [-0.1 + q, -0.5]], det > 1 ? 2 : 1)
    B(ogive, k.c)
    g.poly(k.coupe(ogive, 0, -1, 0.4), sombre)
    if (det) g.line(-0.145 + q * 0.6, -0.4, 0.145 + q * 0.5, -0.4, k.or, det > 1 ? 0.03 : 0.04)
    if (k.dos) {
      if (det) { g.path([[-0.13, 0.27], [-0.15, -0.05], [-0.09, -0.22], [0.09, -0.22], [0.15, -0.05], [0.13, 0.27]], k.dk, det > 1 ? 0.016 : 0.025, false); g.line(-0.07, -0.1, 0.07, -0.1, k.dk, det > 1 ? 0.018 : 0.03) }
      B([[0, 0.02], [0.05, 0.4], [-0.05, 0.4]], sombre)
      return
    }
    const x = sd ? 0.06 : 0
    g.circle(x, 0.15, 0.095, k.fer)
    g.circle(x, 0.15, 0.07, k.glace)
    if (det > 1) g.path([[-0.19, -0.1], [-0.195, 0.02], [-0.18, 0.12]], k.lt, 0.022, false)
    k.E(0, -0.21, 0.09, 0.1, { fin: joie ? 0 : 0.25 })
    k.bouche(0, -0.03, 0.13, true)
  }
})
  })()
  ;(function () {
// Gambette : un gros œil curieux dans une houppe de poils, haut perché sur quatre longues pattes fines à genoux pointus.
// Corps poilu, quatre pattes et pas de bouche : la boule lisse à un œil, deux bras et un sourire est un héros connu (K1).
// NOTE 2026-12 : en joie aussi, les quatre pattes restent des pattes ; deux pieds levés redonnaient ce héros-là, bras au ciel.
const POIL = [[0, -0.25], [0.14, -0.235], [0.25, -0.12], [0.25, 0.02], [0.33, 0.13], [0.2, 0.13], [0.18, 0.25], [0.08, 0.18], [0, 0.27]]
SKIN('gambette', {
  haut: -0.47, ventre: 0.24, tilt: 0,
  dessine(k) {
    const { g, c, sd, w } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', grand = k.det > 1
    // Triste : les genoux s'écartent et le corps descend entre les pattes. Joie : un bond, genoux au ciel et pieds en l'air.
    const cy = triste ? -0.11 : joie ? -0.27 : -0.25, sy = joie ? 0.9 : 1, L = []
    for (let i = 0; i < 4; i++) {
      const j = i < 2 ? -1 : 1, dehors = i % 2 === 0, leve = Math.max(0, i % 3 ? -w : w) * 0.1
      const pied = [j * (dehors ? 0.47 : 0.17), 0.375 - leve], genou = [j * (dehors ? 0.4 : 0.25), dehors ? -0.36 : -0.06]
      if (triste) { genou[0] += j * 0.05; genou[1] += 0.06 }
      if (joie) {
        const z = k.idle(2, dehors ? 0 : 0.5) * 0.02
        genou[0] = j * (dehors ? 0.43 : 0.28); genou[1] = dehors ? -0.42 : -0.5
        pied[0] = j * ((dehors ? 0.5 : 0.3) + z); pied[1] = (dehors ? 0.14 : 0.25) + z
      }
      L.push([[j * 0.14, cy + 0.08], genou, pied, j, dehors])
    }
    const loin = k.mix(k.c, k.N, 0.25)
    k.U(() => { for (const p of L) k.L([p[0], p[1], p[2]], p[4] ? c : loin, 0.06) })
    k.U(() => { for (const p of L) k.O(p[2][0] + (sd ? 0.02 : 0), p[2][1], 0.07, 0.045, k.lt, !grand) })
    if (grand) for (const p of L) if (p[4]) g.circle(p[1][0], p[1][1], 0.04, k.lt)
    // Épi de trois mèches, qui frémit ; en joie il se dresse en éventail et domine la boule.
    const v = k.idle(0.7, 0) * 0.03
    if (joie) k.B([[-0.15, cy - 0.15], [-0.27, cy - 0.28], [-0.14, cy - 0.27], [-0.17 + v, cy - 0.4], [-0.05, cy - 0.29], [v, cy - 0.45], [0.05, cy - 0.29], [0.17 + v, cy - 0.4], [0.14, cy - 0.27], [0.27, cy - 0.28], [0.15, cy - 0.15]], c)
    else if (k.det) k.B([[-0.08, cy - 0.2], [-0.12 + v, cy - 0.31], [-0.03, cy - 0.27], [0.03 + v, cy - 0.37], [0.06, cy - 0.27], [0.15 + v, cy - 0.31], [0.09, cy - 0.2]], c)
    k.B(k.lisse(k.M(POIL), 1).map((p) => [p[0], p[1] * sy + cy]), c)
    if (grand) g.ellipse(-0.14, cy - 0.17, 0.05, 0.03, k.lt)
    if (k.dos) { if (k.det) for (const q of [[-0.1, -0.03, 0.055], [0.09, -0.1, 0.04], [0.06, 0.05, 0.03]]) g.circle(q[0], cy + q[1], q[2], k.lt); return }
    const ex = sd ? 0.07 : 0, ey = cy - 0.02, r = 0.18
    if (triste || k.soot || (k.t + k.seed * 0.7) % 3.4 < 0.12) { k.E(ex, ey, r, 0, { trait: k.e }); return }
    // Le regard se promène : il est curieux de tout.
    const px = ex + (sd ? 0.05 : k.idle(0.23, 0) * 0.045), py = ey + 0.02
    g.circle(ex, ey, r + 0.02, k.mix(k.c, k.N, 0.35))
    g.circle(ex, ey, r, k.W)
    if (k.det && !joie) g.circle(px, py, 0.125, k.mix(k.c, k.N, 0.25))
    if (grand && !joie) g.circle(px, py + 0.03, 0.088, k.mix(k.c2, k.W, 0.3))
    g.circle(px, py, joie ? 0.105 : 0.085, k.N)
    if (joie && k.det) k.etoile(px, py, 0.09, k.idle(0.5, 0) * 0.3, k.or)
    else if (k.det) g.circle(px - 0.035, py - 0.045, 0.034, k.W)
    if (grand) g.circle(px + 0.04, py + 0.045, 0.016, k.W)
    // Joie : la paupière du bas remonte, l'œil rit. Au repos, celle du haut arrondit le regard.
    const pau = k.A(ex, ey, r + 0.005, r + 0.005, 0, 2 * k.P * 23 / 24, 23)
    if (k.det) g.poly(joie ? k.coupe(pau, 0, 1, ey + 0.115) : k.coupe(pau, 0, -1, 0.125 - ey), k.mix(k.ton(joie ? ey + 0.1 : ey - 0.1), k.N, 0.18))
  }
})
  })()
  ;(function () {
// Givrelame : loup de cristal, taillé en facettes, à la crinière d'éclats. Au repos les éclats respirent, un scintillement
// court de pointe en pointe et deux esquilles flottent ; en joie la crinière éclate, en triste elle retombe.
SKIN('givrelame', {
  haut: -0.4, ventre: 0.22, tilt: 0.06, ombre: 0.42,
  dessine(k) {
    const { g, sd, dos, w, det, B, L, M, N, W, P } = k, joie = k.pose === 'joie', triste = k.pose === 'triste'
    const grand = det > 1, LUEUR = '#c9f6ff'
    const clair = (y, t) => k.mix(k.ton(y), W, t), sombre = (y, t) => k.mix(k.ton(y), N, t)
    const pied = (s) => 0.4 - Math.max(0, s * w) * 0.09
    // Couronne d'éclats : [angle en tours depuis le haut, longueur], dans le sens des aiguilles. Rend le contour, et les moitiés éclairées des lames.
    const lames = (cx, cy, r, l) => {
      const bord = [], jour = [], bouts = []
      l.forEach((q, i) => {
        const suite = l[(i + 1) % l.length], a = q[0] * 2 * P - P / 2, d = ((suite[0] - q[0] + 1) % 1) * P
        const lg = q[1] * (joie ? 1.1 : 1) * (1 + k.idle(0.45, i * 1.9) * 0.035), chute = triste ? 0.13 : 0
        const bout = [cx + Math.cos(a) * lg, cy + Math.sin(a) * lg + chute], creux = [cx + Math.cos(a + d) * r, cy + Math.sin(a + d) * r]
        bouts.push(bout)
        bord.push(bout, creux)
        jour.push(bout, [cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75], creux)
      })
      return { bord, jour, bouts }
    }
    const crins = (x) => {
      B(x.bord, k.ton(-0.1) === k.c ? k.lt : clair(-0.1, 0.4))
      if (det) g.poly(x.jour, k.glace)
    }
    // Étincelle à quatre branches, sur une pointe après l'autre.
    const eclat = (x) => {
      if (!grand || k.soot) return
      const v = k.tour(0.5, 0.3), n = Math.floor(k.tour(0.5 / x.bouts.length, 0.3 / x.bouts.length) * x.bouts.length), p = x.bouts[n], r = 0.085 * Math.sin(v * P)
      if (r > 0.02) g.poly([[0, -r], [r * 0.22, -r * 0.22], [r, 0], [r * 0.22, r * 0.22], [0, r], [-r * 0.22, r * 0.22], [-r, 0], [-r * 0.22, -r * 0.22]].map((q) => [p[0] + q[0], p[1] + q[1]]), W)
    }
    const esquille = (x, y, r, i) => {
      const dy = k.idle(0.35, i * 2.1) * 0.03
      B([[x, y - r + dy], [x + r * 0.55, y + dy], [x, y + r + dy], [x - r * 0.55, y + dy]], k.glace)
    }

    const griffes = (x, y) => g.poly([[x - 0.05, y - 0.02], [x + 0.03, y - 0.02], [x + 0.06, y + 0.05], [x + 0.015, y + 0.02], [x + 0.005, y + 0.055], [x - 0.03, y + 0.02], [x - 0.05, y + 0.055]], k.glace)
    const griffesFace = (x, y) => g.poly([[x - 0.08, y], [x + 0.08, y], [x + 0.06, y + 0.06], [x + 0.03, y + 0.015], [x, y + 0.065], [x - 0.03, y + 0.015], [x - 0.06, y + 0.06]], k.glace)

    if (sd) {
      const p = w * 0.12, tete = joie ? -0.05 : triste ? 0.1 : 0
      // Queue : trois lames.
      B([[-0.18, -0.1], [-0.4, -0.1 + (triste ? 0.2 : 0)], [-0.56, joie ? -0.3 : triste ? 0.3 : -0.12], [-0.47, 0.08], [-0.55, triste ? 0.4 : 0.14], [-0.38, 0.18], [-0.24, 0.18]], clair(0, 0.4))
      L([[-0.14 - p, pied(-1)], [-0.2 - p, pied(-1)], [-0.27 - p, 0.27], [-0.22, 0.12], [0.16, 0.12], [0.17 + p, 0.26], [0.16 + p, pied(-1)], [0.22 + p, pied(-1)]], k.dk, 0.09)
      B([[-0.32, -0.02], [-0.12, -0.08], [0.16, -0.02], [0.26, 0.12], [0.14, 0.28], [-0.06, 0.22], [-0.18, 0.28], [-0.36, 0.2]], k.c)
      L([[-0.24, 0.16], [-0.32 + p, 0.27], [-0.25 + p, pied(1)], [-0.17 + p, pied(1)]], k.c, 0.11)
      L([[0.06, 0.14], [0.05 - p, 0.28], [0.03 - p, pied(1)], [0.11 - p, pied(1)]], k.c, 0.12)
      if (grand) { griffes(-0.13 + p, pied(1)); griffes(0.15 - p, pied(1)) }
      const x = lames(0.08, -0.12 + tete * 0.5, 0.26, [[0.25, 0.2], [0.42, 0.36], [0.54, 0.44], [0.65, 0.52], [0.76, 0.56], [0.87, 0.58], [0.975, 0.42]])
      crins(x)
      const h = (l) => l.map((q) => [q[0], q[1] + tete])
      B(triste ? h([[0.04, -0.24], [-0.16, -0.32], [0.16, -0.38]]) : h([[0.03, -0.26], [0.06, -0.59], [0.21, -0.34]]), k.c)
      B(h([[0.02, -0.28], [0.16, -0.37], [0.3, -0.31], [0.38, -0.2], [0.54, -0.14], [0.53, -0.05], [0.34, 0.03], [0.16, 0.03], [0.04, -0.08]]), k.c)
      if (det) g.poly(h([[0.54, -0.14], [0.45, -0.17], [0.46, -0.1], [0.54, -0.09]]), N)
      if (grand) { if (!triste) g.poly(h([[0.07, -0.33], [0.075, -0.52], [0.14, -0.36]]), k.glace); g.poly(h([[0.02, -0.28], [0.16, -0.37], [0.3, -0.31], [0.18, -0.24]]), clair(-0.35, 0.45)) }
      if (grand && !joie) { g.path(h([[0.51, -0.05], [0.36, -0.03], [0.28, -0.06]]), N, 0.02, false); k.dents(0.39, 0.49, -0.045 + tete, 0.05, 2, W) }
      if (joie) { g.poly(h([[0.5, -0.05], [0.28, -0.07], [0.32, 0.06], [0.42, 0.07]]), N); k.dents(0.35, 0.49, -0.055 + tete, 0.05, 2, W) }
      k.E(0.28, -0.18 + tete, 0.055, 0, { fixe: true, fin: 0.5, lueur: LUEUR })
      if (grand) { esquille(-0.42, -0.42, 0.045, 1) }
      eclat({ bouts: x.bouts.slice(2) })
      return
    }

    // Queue sur le côté ; de dos elle passe devant le corps, de l'autre côté, et grandit.
    const queue = () => {
      const q = dos ? [[-0.06, 0.13], [-0.24, 0.07], [-0.36, -0.12], [-0.39, 0.05], [-0.54, 0], [-0.46, 0.15], [-0.55, 0.27], [-0.32, 0.33], [-0.02, 0.32]]
        : [[0.1, 0.24], [0.2, 0.04], [0.42, joie ? -0.02 : triste ? 0.3 : 0.08], [0.43, 0.2], [0.52, triste ? 0.4 : 0.24], [0.34, 0.33], [0.12, 0.34]]
      B(q, clair(0.2, 0.4))
      if (dos && det) g.poly(q.slice(2, 7).concat([[-0.18, 0.21]]), k.glace)
    }
    if (!dos) queue()
    L([[-0.26, pied(1)], [-0.21, pied(1)], [-0.2, 0.2], [0.2, 0.2], [0.21, pied(-1)], [0.26, pied(-1)]], k.dk, 0.09)
    L([[-0.13, pied(-1)], [-0.09, pied(-1)], [-0.13, 0.1], [0.13, 0.1], [0.09, pied(1)], [0.13, pied(1)]], k.c, 0.115)
    if (grand && !dos) for (let j = -1; j < 2; j += 2) griffesFace(j * 0.11, pied(j))
    B(M([[0, 0.06], [0.2, 0.06], [0.18, 0.2], [0.08, 0.32], [0, 0.34]]), k.c)
    // En miniature, cinq lames couchées : l'étoile entière avalait les oreilles et le museau.
    const x = lames(0, -0.12, 0.29, det ? [[0, 0.4], [0.12, 0.5], [0.215, 0.53], [0.315, 0.5], [0.425, 0.4], [0.575, 0.4], [0.685, 0.5], [0.785, 0.53], [0.88, 0.5]] : [[0.29, 0.53], [0.39, 0.46], [0.5, 0.36], [0.61, 0.46], [0.71, 0.53]])
    crins(x)
    for (let j = -1; j < 2; j += 2) {
      const e = triste ? [[j * 0.06, -0.3], [j * 0.34, -0.36], [j * 0.2, -0.16]] : [[j * 0.04, -0.3], [j * (det ? 0.17 : 0.19), det ? -0.63 : -0.69], [j * (det ? 0.24 : 0.26), -0.2]]
      B(e, k.c)
      if (grand && !dos) g.poly(e.map((q) => [q[0] * 0.7 + j * 0.046, q[1] * 0.7 - 0.07]), k.glace)
    }
    if (dos) {
      B(M([[0, -0.36], [0.16, -0.3], [0.23, -0.16], [0.2, -0.03], [0, 0]]), k.c)
      if (grand) { g.poly([[0, -0.36], [-0.16, -0.3], [-0.23, -0.16], [0, -0.2]], clair(-0.3, 0.4)); g.poly([[0, -0.2], [0.23, -0.16], [0.2, -0.03], [0, 0]], sombre(-0.1, 0.2)) }
      // Trois lames retombent sur la nuque : une tête finie en pointe se lisait comme un écusson.
      const nuque = [[-0.2, 0.07], [-0.1, -0.02], [0, 0.12], [0.1, -0.02], [0.2, 0.07], [0.22, -0.1], [0, -0.17], [-0.22, -0.1]]
      B(nuque, clair(-0.1, 0.4))
      if (det) g.poly([nuque[0], [-0.18, -0.09], [0, -0.14], nuque[2], nuque[1]], k.glace)
      queue()
      eclat(x)
      return
    }
    // Tête : losange long, joues en pointe, museau clair.
    B(M([[0, -0.36], [0.13, -0.32], [0.23, -0.17], [0.25, -0.03], [0.13, 0.04], [0.07, 0.13], [0, 0.15]]), k.c)
    if (grand) {
      // NOTE 2026-12 (E53) : deux facettes au front, une par côté ; six découpaient le visage au point de le perdre.
      g.poly([[0, -0.36], [-0.13, -0.32], [-0.08, -0.2], [0, -0.14]], clair(-0.3, 0.45))
      g.poly([[0, -0.36], [0.13, -0.32], [0.08, -0.2], [0, -0.14]], clair(-0.3, 0.2))
    }
    g.poly(M([[0, -0.1], [0.05, -0.08], [0.1, 0.03], [0.06, 0.12], [0, 0.14]]), k.lt)
    if (det) g.poly([[-0.05, -0.03], [0.05, -0.03], [0, 0.03]], N)
    if (joie) { g.poly([[-0.07, 0.05], [0.07, 0.05], [0.04, 0.14], [-0.04, 0.14]], N); k.dents(-0.06, 0.06, 0.05, 0.04, 3, W) }
    else if (grand) { g.path((triste ? [[-0.075, 0.1], [0, 0.06], [0.075, 0.1]] : [[-0.09, 0.05], [-0.04, 0.09], [0, 0.06], [0.04, 0.09], [0.09, 0.05]]), N, 0.02, false); if (!triste) for (let j = -1; j < 2; j += 2) g.poly([[j * 0.035, 0.085], [j * 0.08, 0.06], [j * 0.06, 0.14]], W) }
    k.E(0, -0.12, 0.06, 0.12, { fin: joie ? 0.25 : 0.55, lueur: LUEUR })
    if (grand) { esquille(-0.46, -0.52, 0.045, 1); esquille(0.45, -0.55, 0.035, 2) }
    eclat(x)
  }
})
  })()
  ;(function () {
// Minerval : taureau de fer et de lave, tête basse, cornes en croissant plus larges que lui, crinière de feu.
// Corne : courbe du second degré p (x0, y0, x1, y1, x2, y2), large de l à la base et nulle au bout, dessinée depuis t = de.
const en = (p, t, i) => (1 - t) * (1 - t) * p[i] + 2 * t * (1 - t) * p[2 + i] + t * t * p[4 + i]
function corne(p, l, de, n) {
  const a = [], b = []
  for (let i = 0; i <= n; i++) {
    const t = de + (1 - de) * i / n, x = en(p, t, 0), y = en(p, t, 1), s = Math.min(1, t + 0.02), r = s - 0.02
    const dx = en(p, s, 0) - en(p, r, 0), dy = en(p, s, 1) - en(p, r, 1), q = l / 2 * Math.pow(1 - t, 0.7) / (Math.sqrt(dx * dx + dy * dy) || 1)
    a.push([x - dy * q, y + dx * q])
    if (i < n) b.push([x + dy * q, y - dx * q])
  }
  return a.concat(b.reverse())
}
const miroir = (pts, j) => (j > 0 ? pts : pts.map((p) => [-p[0], p[1]]))
// Fissure de lave : une lentille brisée, pointue aux deux bouts, qui respire (v). Posée en (x, y), à l'échelle s.
const FISSURE = [[0.02, -0.15], [0.05, -0.05], [0.0, -0.01], [0.055, 0.06], [-0.02, 0.17], [0.0, 0.07], [-0.055, 0.03], [-0.005, -0.04], [-0.02, -0.08]]
function fissure(k, x, y, s, j, v) {
  const f = (q) => FISSURE.map((p) => [x + j * p[0] * s * q, y + p[1] * s * (q > 1 ? 1.08 : q)])
  k.g.poly(f(1.5), k.e); k.g.poly(f(0.85 + v), k.feu)
}
// Une corne : fer, bague d'or, bout chauffé au rouge.
function dresser(k, p, l, j, grand, forge) {
  const n = grand ? 9 : 4, { g } = k
  if (!forge) k.B(miroir(corne(p, l, 0, n), j), k.fer)
  g.poly(miroir(corne(p, l, 0.6, n > 4 ? 6 : 3), j), k.feu)
  if (!grand) return
  const c = miroir(corne(p, l, 0.52, 1), j)
  g.line(c[0][0], c[0][1], c[2][0], c[2][1], k.or, 0.034)
}

SKIN('minerval', {
  haut: -0.4, ventre: 0.24, tilt: 0.05, ombre: 0.46,
  dessine(k) {
    const { g, w, B } = k, grand = k.det > 1, joie = k.pose === 'joie', triste = k.pose === 'triste'
    const v = 0.15 + k.idle(0.5, 0) * 0.15, feu = triste ? 0.45 : joie ? 1.2 : 1
    if (k.sd) return profil(k, v, feu, grand)

    if (grand) for (let j = -1; j < 2; j += 2) k.flamme(j * 0.15, -0.24, 0.22, 0.32 * feu, j * 0.3)
    k.flamme(0, -0.26, 0.28, 0.38 * feu, 0)
    // Bosse, poitrail et pattes de devant d'un seul tenant : une seule ombre, massive.
    const l1 = 0.4 - Math.max(0, w) * 0.09, l2 = 0.4 - Math.max(0, -w) * 0.09, court = grand ? 0 : 0.09
    // Sur le terrain, les deux sabots en une forme, reliée derrière le ventre : l'appel gagné paie la lave.
    if (!grand) B([[0.17, 0.2], [0.36, l1 - 0.12], [0.4, l1 + 0.02], [0.14, l1 + 0.02], [0.13, 0.25], [-0.13, 0.25], [-0.14, l2 + 0.02], [-0.4, l2 + 0.02], [-0.36, l2 - 0.12], [-0.17, 0.2]], k.fer, true)
    B([[0.16, -0.33], [0.31, -0.27], [0.41, -0.12], [0.43, 0.06], [0.38, 0.22], [0.36, l1 - court], [0.17, l1 - court], [0.13, 0.26], [0, 0.29],
      [-0.13, 0.26], [-0.17, l2 - court], [-0.36, l2 - court], [-0.38, 0.22], [-0.43, 0.06], [-0.41, -0.12], [-0.31, -0.27], [-0.16, -0.33]], k.c)
    // Même loin, la lave court d'un flanc à l'autre, d'un seul trait qui passe derrière la tête ; le numéro garde son milieu.
    if (!grand && !k.dos) B(k.M([[0, -0.05], [0.2, -0.03], [0.33, -0.1], [0.31, 0.02], [0.38, 0.03], [0.26, 0.23], [0.27, 0.1], [0.17, 0.12], [0, 0.02]]), k.feu)
    for (let j = -1; j < 2; j += 2) {
      const l = j > 0 ? l1 : l2
      if (grand) B([[j * 0.18, l - 0.1], [j * 0.35, l - 0.1], [j * 0.4, l + 0.02], [j * 0.14, l + 0.02]], k.fer)
      if (grand && !k.pose) fissure(k, j * 0.32, 0.1, 0.95, j, v)
      // En joie, il se cabre : deux sabots battent l'air devant lui.
      if (joie) {
        const y = -0.02 + k.idle(2, j) * 0.03
        k.L([[j * 0.29, 0.14], [j * 0.44, 0.1], [j * 0.47, y]], k.c, 0.12)
        B([[j * 0.4, y], [j * 0.54, y], [j * 0.56, y - 0.12], [j * 0.38, y - 0.12]], k.fer)
      }
    }
    const p = triste ? [0.12, -0.27, 0.66, -0.26, 0.5, 0.02] : [0.1, -0.27, 0.66, -0.14, 0.46, -0.61]
    // Sur le terrain, le fer des deux cornes d'une seule forme : leur lien se perd derrière la tête.
    if (!grand) B(k.M(corne(p, 0.18, 0, 4)), k.fer)
    dresser(k, p, 0.18, 1, grand, !grand); dresser(k, p, 0.18, -1, grand, !grand)
    const o = triste ? 0.1 : 0, oreille = [[0.22, -0.26], [0.35, -0.2 + o], [0.32, -0.13 + o * 1.4], [0.2, -0.15]]
    if (k.dos) {
      // Nuque, échine blindée de trois plaques ourlées de lave, queue en torche.
      B(k.M([[0.1, -0.41], [0.19, -0.36]].concat(oreille, [[0.08, -0.08]])), k.c)
      if (grand) {
        k.flamme(0, -0.12, 0.2, 0.36 * feu, 0)
        for (let i = 2; i >= 0; i--) { const y = -0.1 + i * 0.1, l = 0.14 - i * 0.025; B([[-l, y], [0, y - 0.05], [l, y], [l * 0.7, y + 0.09], [0, y + 0.13], [-l * 0.7, y + 0.09]], k.fer) }
      }
      else {
        B([[-0.14, -0.12], [0, -0.18], [0.14, -0.12], [0.08, 0.12], [0, 0.17], [-0.08, 0.12]], k.fer)
        g.poly([[-0.09, -0.06], [0, -0.1], [0.09, -0.06], [0, 0.08]], k.feu)
      }
      // La queue bat d'un côté, dressée comme une torche.
      const q = k.idle(0.6, 0) * 0.03
      g.path([[0.05, 0.2], [0.18, 0.24], [0.27 + q, 0.14]], k.e, 0.08, false)
      k.flamme(0.27 + q, 0.17, 0.19, 0.29 * feu, 0.1)
      return
    }
    // Tête en coin, oreilles comprises : elles pendent quand il est triste.
    B(k.M([[0.1, -0.41], [0.19, -0.36]].concat(oreille, [[0.15, 0.02]])), grand ? k.c : k.ton(-0.2))
    if (grand) {
      B([[-0.075, -0.42], [0.075, -0.42], [0.055, -0.2], [0, -0.09], [-0.055, -0.2]], k.fer)
      g.poly([[0, -0.37], [0.035, -0.29], [0, -0.18], [-0.035, -0.29]], k.feu)
    }
    // Mufle de fer : naseaux rougeoyants, anneau d'or ; en joie la gueule s'ouvre sur la forge.
    if (joie) { B([[-0.12, 0.04], [0.12, 0.04], [0.1, 0.2], [0, 0.24], [-0.1, 0.2]], k.fer); g.poly([[-0.09, 0.06], [0.09, 0.06], [0.07, 0.18], [-0.07, 0.18]], k.N); g.ellipse(0, 0.17, 0.06, 0.035, k.feu) }
    const m = joie ? -0.03 : 0
    B([[-0.13, -0.06 + m], [0.13, -0.06 + m], [0.18, 0.02 + m], [0.15, 0.11 + m], [-0.15, 0.11 + m], [-0.18, 0.02 + m]], k.fer)
    if (grand) {
      for (let j = -1; j < 2; j += 2) { g.ellipse(j * 0.095, 0.03 + m, 0.038, 0.028, k.N); g.ellipse(j * 0.095, 0.038 + m, 0.02, 0.014, k.feu) }
      g.ring(0, 0.11 + m, 0.05, k.e, 0.05); g.ring(0, 0.11 + m, 0.05, k.or, 0.03)
    } else g.ring(0, 0.1 + m, 0.06, k.or, 0.04)
    // Orbites sombres : le regard brûle aussi sur une robe claire.
    g.poly(k.M([[0, -0.13], [0.03, -0.2], [0.2, -0.27], [0.21, -0.14], [0.13, -0.08]]), k.e)
    k.E(0, -0.17, 0.066, 0.12, { fin: 0.75, lueur: k.feu2 })
  }
})

// Profil : la charge. Croupe basse, bosse énorme, tête au ras du sol, queue en torche.
function profil(k, v, feu, grand) {
  const { g, w, B } = k, s = w * 0.07, q = k.idle(0.6, 0) * 0.04
  g.path([[-0.4, -0.02], [-0.48, -0.1], [-0.46 + q, -0.22]], k.e, 0.08, false)
  k.flamme(-0.46 + q, -0.18, 0.17, 0.27 * feu, -0.1)
  if (grand) { k.flamme(-0.18, -0.16, 0.22, 0.26 * feu, -0.6); k.flamme(0.2, -0.26, 0.22, 0.3 * feu, -0.1) }
  k.flamme(0.02, -0.24, 0.3, 0.38 * feu, -0.4)
  // Pattes du fond, plus sombres.
  if (grand) for (const x of [-0.19, 0.17]) k.R(x - s - 0.06, 0.1, x - s + 0.06, 0.4, k.dk, 0.02)
  else g.poly([[-0.25, 0.08], [0.23, 0.08], [0.23, 0.4], [0.11, 0.4], [0.11, 0.14], [-0.13, 0.14], [-0.13, 0.4], [-0.25, 0.4]].map((p) => [p[0] - s, p[1]]), k.dk)
  if (!grand) g.poly([[0.02, 0.1], [0.19 + s, 0.29], [0.23 + s, 0.42], [0.02 + s, 0.42], [-0.01, 0.14], [-0.17, 0.12], [-0.2 - s, 0.42], [-0.375 - s, 0.42], [-0.365 - s, 0.29], [-0.33, 0.1]], k.fer)
  const bas = grand ? 0.4 : 0.31
  B([[-0.4, -0.1], [-0.24, -0.15], [-0.08, -0.3], [0.08, -0.36], [0.24, -0.3], [0.34, -0.06], [0.24, 0.14], [0.19 + s, bas], [0.03 + s, bas], [0.0, 0.18],
    [-0.18, 0.15], [-0.21 - s, bas], [-0.36 - s, bas], [-0.35, 0.2], [-0.44, 0.06]], k.c)
  if (grand) for (const x of [0.11 + s, -0.285 - s]) B([[x - 0.08, 0.31], [x + 0.07, 0.31], [x + 0.11, 0.42], [x - 0.09, 0.42]], k.fer)
  if (grand) {
    // Épaulière d'une seule lame ; la lave reste au flanc.
    B([[-0.14, -0.27], [0.06, -0.36], [0.14, -0.18], [0.05, -0.04], [-0.12, -0.1]], k.fer)
    fissure(k, -0.28, 0.02, 0.9, 1, v)
  } else B([[-0.3, -0.13], [-0.12, -0.2], [-0.17, -0.06], [-0.07, -0.07], [-0.22, 0.14], [-0.2, 0.0], [-0.32, 0.02]], k.feu)
  B([[0.17, -0.24], [0.28, -0.29], [0.4, -0.2], [0.52, 0.02], [0.5, 0.15], [0.34, 0.19], [0.2, 0.06]], grand ? k.c : k.ton(-0.05))
  B([[0.42, -0.04], [0.52, 0.0], [0.55, 0.1], [0.49, 0.19], [0.36, 0.18]], k.fer)
  dresser(k, [0.22, -0.24, 0.6, -0.16, 0.48, -0.6], 0.18, 1, grand)
  if (grand) {
    g.ellipse(0.49, 0.06, 0.032, 0.026, k.N); g.ellipse(0.49, 0.066, 0.018, 0.013, k.feu)
    g.ring(0.54, 0.12, 0.04, k.e, 0.05); g.ring(0.54, 0.12, 0.04, k.or, 0.026)
  } else g.ring(0.52, 0.12, 0.05, k.or, 0.04)
  g.poly([[0.24, -0.15], [0.35, -0.14], [0.44, -0.04], [0.36, 0.02], [0.25, -0.01]], k.e)
  k.E(0.33, -0.07, 0.06, grand ? 0.001 : 0, { fin: 0.6, lueur: k.feu2 })
}
  })()
  ;(function () {
// Najar : cobra royal dressé sur ses anneaux, capuche déployée où deux faux yeux d'or veillent, joyau au front.
// Moitiés droites de la capuche (du crâne au cou) et de sa doublure ; puis un faux œil. Le souffle les élargit ou les replie.
const CAPE = [[0.08, -0.52], [0.32, -0.56], [0.55, -0.42], [0.56, -0.22], [0.36, -0.03], [0.13, 0.04], [0.15, 0.3]]
const DOUBLURE = [[0.1, -0.44], [0.3, -0.47], [0.45, -0.37], [0.45, -0.23], [0.3, -0.09], [0.1, 0.0]]
const LARME = [[0.35, -0.44], [0.41, -0.29], [0.28, -0.1], [0.24, -0.27]]

SKIN('najar', {
  haut: -0.5, ventre: 0.2, tilt: 0.07, ombre: 0.46,
  dessine(k) {
    const { g, w, B, M, sd } = k, grand = k.det > 1, joie = k.pose === 'joie', triste = k.pose === 'triste'
    // NOTE 2026-12-24 (E53) : sur le terrain, le pas fait taire la vie au repos ; les deux mêlés ne repassaient jamais par la
    // même pose, et aucun tracé ne se gardait (kernel.js, s.path).
    const doux = grand ? 2 : 1, vie = (hz, ph) => k.marche && !grand ? 0 : k.idle(hz, ph)
    const q = grand ? k.idle(0.35, 0) : Math.round(vie(0.35, 0) * 3) / 3, souffle = triste ? 0.6 : (joie ? 1.02 : 0.97) + (grand ? k.idle(0.5, 1) : q) * 0.03
    const onde = q * 0.022 + w * 0.02, bas = triste ? 0.1 : 0
    // Plus un point est haut, plus il suit l'ondulation ; les anneaux ne bougent pas.
    const pli = (l, e) => l.map((p) => { const h = Math.max(0, 0.2 - p[1]) / 0.7; return [p[0] * (e || 1) + onde * h, p[1] + bas * h] })
    // Sur le terrain, le crâne n'a qu'un ton : un appel de moins.
    const crane = grand ? k.c : k.ton(-0.38)
    // La langue pointe un tiers du temps, puis rentre : un serpent qui goûte l'air.
    const f = k.tour(0.4, 0), sort = joie ? 1 : triste ? 0.55 : f < 0.35 ? 1 : 0.35
    if (sd) profil()
    else buste()
    // Deux anneaux posés l'un sur l'autre ; en marche ils glissent en sens contraire, et le serpent avance sans pattes.
    // La queue prolonge l'anneau du bas d'un seul tenant et se redresse, à l'opposé de la marche.
    const a = w * 0.02, bout = vie(0.7, 2) * 0.02, sens = sd || k.dos ? -1 : 1
    const bas1 = k.A(0, 0.315, 0.42, 0.115, 0.3 * k.P, 1.72 * k.P, grand ? 24 : 14).concat(k.lisse([[0.35, 0.2], [0.41, 0.12], [0.43, 0.04], [0.48 + bout, -0.04], [0.505 + bout, 0.06], [0.51, 0.18], [0.47, 0.32], [0.38, 0.4]], 1).slice(0, -2))
    B(bas1.map((p) => [p[0] * sens - a, p[1]]), k.c)
    k.O(a, 0.205, 0.29, 0.095, k.c)
    if (grand) {
      g.path(k.A(-a, 0.29, 0.35, 0.1, 0.14 * k.P, 0.86 * k.P, 12), k.lt, 0.03, false)
      g.path(k.A(a, 0.185, 0.23, 0.08, 0.2 * k.P, 0.8 * k.P, 10), k.lt, 0.026, false)
    }

    function buste() {
      B(k.lisse(pli(M(CAPE), souffle), doux), k.c)
      if (k.dos) {
        // Nuque : les deux faux yeux reliés d'un trait, la marque qu'il montre à qui le suit.
        const l = pli([[0.29, -0.26], [0, -0.06], [-0.29, -0.26]], souffle)
        g.path(l, k.e, 0.05 + 2 * k.ol, false)
        for (const p of [l[0], l[2]]) k.O(p[0], p[1], 0.1, 0.115, k.or)
        g.path(l, k.or, 0.05, false)
        for (const p of [l[0], l[2]]) g.ellipse(p[0], p[1], 0.045, 0.065, k.e)
        B(k.lisse(pli(M([[0.07, -0.58], [0.19, -0.52], [0.23, -0.38], [0.1, -0.24], [0.03, -0.2]])), doux), k.c)
        if (grand) B(pli([[0, -0.52], [0.05, -0.42], [0, -0.28], [-0.05, -0.42]]), k.or)
        return
      }
      g.poly(k.lisse(pli(M(DOUBLURE), souffle), doux), k.dk)
      for (let j = -1; j < 2; j += 2) {
        const l = pli(LARME.map((p) => [j * p[0], p[1]]), souffle)
        g.poly(k.lisse(l, 2), k.or)
        if (grand) g.ellipse(l[0][0] * 0.5 + l[2][0] * 0.5, l[1][1], 0.026, 0.055, k.e)
      }
      // Gorge claire, trois plaques.
      B(k.lisse(pli(M([[0.1, -0.3], [0.13, -0.1], [0.1, 0.06], [0.1, 0.24]])), 1), k.lt, !grand)
      if (grand) for (let i = 0; i < 3; i++) { const l = pli([[-0.1, -0.1 + i * 0.075], [0.1, -0.1 + i * 0.075]]); g.line(l[0][0], l[0][1], l[1][0], l[1][1], k.mix(k.lt, k.dk, 0.45), 0.025) }
      tete()
    }
    function tete() {
      const ox = onde, oy = bas, z = (l) => l.map((p) => [p[0] + ox, p[1] + oy])
      const m = joie ? 0.1 : 0.03
      // Langue fourchue ; sur le terrain, seul le profil la montre : de face elle brouillait les crocs.
      const y = -0.2 + oy + m, l = 0.15 * sort
      if (grand || k.pose) g.poly([[-0.016, -0.05], [-0.016, l * 0.55], [-0.05, l], [0, l * 0.72], [0.05, l], [0.016, l * 0.55], [0.016, -0.05]].map((p) => [ox + p[0], y + p[1]]), k.rouge)
      if (grand || joie) B(z(M([[0.12, -0.3], [0.1, -0.21 + m], [0.05, -0.17 + m]])), k.e, true)
      g.poly(z(M([[0.05, -0.27], [0.075, -0.13 + (joie ? 0.03 : 0)], [0.11, -0.27]])), k.os)
      B(k.lisse(z(M([[0.08, -0.57], [0.2, -0.52], [0.26, -0.38], [0.17, -0.25], [0.07, -0.21]])), doux), crane)
      g.poly(z(M([[0.03, -0.35], [0.2, -0.45], [0.2, -0.33], [0.08, -0.29]])), k.e)
      k.E(ox, -0.365 + oy, 0.06, 0.115, { fin: 0.8, lueur: k.feu2 })
      // Joyau au front.
      B(z([[0, -0.6], [0.07, -0.5], [0, -0.38], [-0.07, -0.5]]), k.or)
      g.poly(z([[0, -0.55], [0.032, -0.495], [0, -0.44], [-0.032, -0.495]]), k.rouge)
    }
    // Profil : la capuche se voit par la tranche, dans le dos ; la tête file vers l'avant, gueule entrouverte.
    function profil() {
      const z = pli
      const c = triste ? 0.12 : 0, rubis = z([[0.2, -0.54]])[0]
      B(k.lisse(z([[0.04, -0.52], [-0.2 + c, -0.54], [-0.42 + c, -0.36], [-0.36 + c, -0.12], [-0.12, 0.02], [-0.12, 0.26], [0.15, 0.26], [0.2, 0.06], [0.2, -0.24]]), doux), k.c)
      B(k.lisse(z([[0.08, -0.3], [0.22, -0.26], [0.23, 0.0], [0.17, 0.24], [0.06, 0.24], [0.1, 0.0]]), 1), k.lt, true)
      if (grand) for (let i = 0; i < 3; i++) { const l = z([[0.09, -0.13 + i * 0.085], [0.2, -0.11 + i * 0.085]]); g.line(l[0][0], l[0][1], l[1][0], l[1][1], k.mix(k.lt, k.dk, 0.45), 0.025) }
      const o = z([[-0.18 + c * 0.5, -0.26]])[0]
      k.O(o[0], o[1], 0.085, 0.13, k.or)
      if (grand) g.ellipse(o[0], o[1], 0.035, 0.065, k.e)
      const m = joie ? 0.09 : 0.03, t = 0.12 * sort, x = 0.38, y = -0.27 + m
      g.poly(z([[-0.1, -0.016], [t * 0.5, -0.016], [t, -0.05], [t * 0.72, 0], [t, 0.05], [t * 0.5, 0.016], [-0.1, 0.016]].map((p) => [x + p[0], y + p[1]])), k.rouge)
      B(z([[0.08, -0.3], [0.38, -0.26 + m], [0.34, -0.2 + m], [0.12, -0.2]]), k.c, !grand)
      g.poly(z([[0.3, -0.3], [0.34, -0.17 + m * 0.5], [0.38, -0.3]]), k.os)
      B(k.lisse(z([[-0.06, -0.46], [0.08, -0.57], [0.28, -0.52], [0.46, -0.4], [0.47, -0.31], [0.36, -0.28], [0.06, -0.26], [-0.04, -0.34]]), doux), crane)
      g.poly(z([[0.12, -0.45], [0.33, -0.41], [0.3, -0.33], [0.17, -0.34]]), k.e)
      const e = z([[0.22, -0.385]])[0]
      k.E(e[0], e[1], 0.055, 0, { fixe: true, fin: 0.8, lueur: k.feu2 })
      B(z([[0.1, -0.54], [0.2, -0.62], [0.28, -0.49], [0.2, -0.47]]), k.or)
      g.circle(rubis[0], rubis[1], 0.03, k.rouge)
    }
  }
})
  })()
  ;(function () {
// Nimbus : petit nuage d'orage boudeur, ventre sombre, éclairs aux joues ; il flotte au-dessus d'un éclair.
// Contour d'un tas de bouffées [x, y, rayon] vu de (0, y0) : le point le plus loin sur chaque rayon, n points. Un seul
// polygone, pour que le dégradé ne coûte qu'une forme.
const contour = (b, y0, n) => {
  const l = []
  for (let i = 0; i < n; i++) {
    const t = i / n * 2 * Math.PI, ux = Math.cos(t), uy = Math.sin(t)
    let d = 0
    for (const q of b) {
      const p = q[0] * ux + (q[1] - y0) * uy, h = q[2] * q[2] - (q[0] * uy - (q[1] - y0) * ux) ** 2
      if (h > 0) d = Math.max(d, p + Math.sqrt(h))
    }
    l.push([ux * d, y0 + uy * d])
  }
  return l
}
const FACE = contour([[0.02, -0.08, 0.3], [-0.36, 0.03, 0.17], [0.38, 0.05, 0.15], [-0.2, -0.2, 0.2], [0.17, -0.28, 0.23], [-0.13, 0.05, 0.17], [0.17, 0.05, 0.17]], -0.05, 60)
const COTE = contour([[0.08, -0.08, 0.29], [-0.29, 0.02, 0.18], [0.36, 0.03, 0.17], [-0.12, -0.21, 0.21], [0.2, -0.27, 0.23], [-0.45, 0.1, 0.08], [0.12, 0.05, 0.17], [-0.1, 0.05, 0.17]], -0.05, 60)
const ECLAIR = [[0.05, -0.5], [-0.32, 0.08], [-0.04, 0.08], [-0.12, 0.5], [0.32, -0.12], [0.03, -0.12], [0.2, -0.5]]
SKIN('nimbus', {
  haut: -0.46, ventre: 0.1, tilt: 0.05, ombre: 0.32,
  dessine(k) {
    const { g, c, sd } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', grand = k.det > 1
    const eclair = (x, y, h, j) => ECLAIR.map((p) => [x + p[0] * h * j, y + p[1] * h])
    const vol = k.idle(0.6, 0) * 0.015, corps = (sd ? COTE : FACE).map((p) => [p[0], p[1] + vol])
    // L'orage dessous : un éclair qui tressaute ; en triste, une vraie averse.
    if (triste) for (let i = 0; i < (k.det ? 7 : 3); i++) {
      const q = k.tour(1.1, i * 0.37), x = (i - (k.det ? 3 : 1)) * (k.det ? 0.12 : 0.24)
      g.line(x, 0.18 + q * 0.16, x - 0.02, 0.26 + q * 0.16, k.glace, k.det > 1 ? 0.026 : 0.035)
    } else {
      const f = k.tour(0.8, 0) < 0.15 ? 0.04 : 0
      if (k.det) for (let j = -1; j < 2; j += 2) { const q = k.tour(0.7, j * 0.2 + 0.4) * 0.1; g.line(j * 0.27, 0.2 + q, j * 0.27 - 0.02, 0.26 + q, k.glace, k.det > 1 ? 0.028 : 0.04) }
      k.B(eclair(0, 0.23, 0.38 + f, 1), k.or)
    }
    // Mains en bouffées, pour la joie seulement.
    if (joie && !k.dos) for (let j = -1; j < 2; j += 2) k.O(j * 0.49, -0.27 + k.idle(2, j) * 0.05, 0.075, 0.075, c)
    k.B(corps, c)
    // Ventre chargé de pluie, à bord festonné. Le contour part de la droite et passe par le bas : la coupe finit à gauche.
    const bas = k.coupe(corps, 0, 1, 0.08 + vol), n = bas.length, x0 = bas[n - 1][0], x1 = bas[0][0]
    for (let i = 1; i < 16; i++) bas.push([x0 + (x1 - x0) * i / 16, 0.08 + vol + Math.abs(Math.sin(i / 16 * 4 * k.P)) * 0.035])
    g.poly(bas, k.mix(k.mix(k.c, k.c2, 0.5), k.N, 0.25))
    if (grand) {
      g.arc(sd ? 0.2 : 0.17, -0.28 + vol, 0.17, k.P * 1.1, k.P * 1.6, k.lt, 0.034)
      g.arc(sd ? -0.12 : -0.2, -0.19 + vol, 0.14, k.P * 1.02, k.P * 1.42, k.lt, 0.034)
      if (!sd) g.arc(-0.36, 0.03 + vol, 0.11, k.P * 1.1, k.P * 1.45, k.lt, 0.026)
    }
    if (k.dos) return
    const x = sd ? 0.12 : 0
    if (k.det && !triste) for (let j = -1; j < 2; j += 2) if (!sd || j > 0) k.B(eclair(x + j * 0.3, 0.02 + vol, 0.16, j), k.or)
    k.E(x, -0.12 + vol, 0.1, 0.135, joie ? undefined : { fin: 0.22 })
    if (k.det && !k.pose && !k.soot) {
      const l = sd ? 0.08 : 0
      for (let j = -1; j < 2; j += 2) g.line(x + l + j * (sd ? 0.02 : 0.05), -0.215 + vol, x + l + j * (sd ? 0.14 : 0.21), -0.265 + vol, k.N, k.det > 1 ? 0.03 : 0.04)
      g.path(k.A(x + l, 0.06 + vol, 0.06, 0.05, k.P * 1.12, k.P * 1.88, 6), k.N, k.det > 1 ? 0.024 : 0.03, false)
    }
    k.bouche(x, 0.015 + vol, 0.15)
  }
})
  })()
  ;(function () {
// Noctule : chauve-souris élégante, une aile ouverte et l'autre drapée en cape, longues oreilles, jabot de fourrure et lune d'or.
SKIN('noctule', {
  haut: -0.38, ventre: 0.25, tilt: 0.1,
  dessine(k) {
    const { g, sd, dos, w, B, O, det } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', fin = det > 1
    const teint = (y, t) => k.mix(k.ton(y), t > 0 ? k.W : k.N, Math.abs(t))
    const v = k.idle(0.4, 0) * 0.015 + Math.abs(w) * 0.04, b = joie ? k.idle(2, 0) * 0.04 : 0

    // Les deux pattes d'un seul trait, par le ventre.
    const l = (j) => 0.41 - Math.max(0, j * w) * 0.08, px = (j) => j * 0.08 + (sd ? j * w * 0.06 : 0), bout = (j) => (sd ? 0.08 : j * 0.05)
    g.path([[px(-1) + bout(-1), l(-1)], [px(-1), l(-1)], [px(-1), 0.24], [px(1), 0.24], [px(1), l(1)], [px(1) + bout(1), l(1)]], k.e, 0.055, false)

    // Bord d'aile : des bouts de doigts reliés par des festons creusés vers le poignet (cx, cy).
    const feston = (bouts, cx, cy, creux) => {
      const out = []
      for (let i = 0; i < bouts.length; i++) {
        const p = bouts[i], q = bouts[i + 1]
        out.push(p)
        if (q) for (const f of [0.25, 0.5, 0.75]) {
          const x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, h = creux * 4 * f * (1 - f)
          out.push([x + (cx - x) * h, y + (cy - y) * h])
        }
      }
      return out
    }
    const ouverte = dos ? 1 : -1
    const pg = joie ? [0.42, -0.5 + b] : [0.4, -0.31 - v]
    const doigts = joie ? [[0.55, -0.2 + b], [0.5, 0.06], [0.3, 0.2], [0.1, 0.24]] : [[0.55, 0.07 - v], [0.47, 0.29 - v], [0.28, 0.37], [0.09, 0.32]]
    const griffe = (x, y, s) => g.poly([[x - 0.03 * s, y + 0.02], [x + 0.03 * s, y - 0.1], [x + 0.045 * s, y + 0.03]], k.os)
    if (sd) {
      // De profil, la cape traîne derrière et claque avec le pas.
      const f = k.idle(0.5, 0) * 0.02 - Math.abs(w) * 0.05, a = joie ? [-0.32, -0.56 + b] : [-0.3, -0.26 - v]
      const d = joie ? [[-0.54, -0.28 + b], [-0.5, 0.02], [-0.3, 0.2], [0, 0.26]] : [[-0.5 + f, 0.05 + f], [-0.52 + f, 0.32 + f], [-0.28, 0.38], [0, 0.33]]
      if (fin) griffe(a[0], a[1], -1)
      B([[0.08, -0.1], [-0.1, -0.14], a].concat(feston(d, a[0], a[1], 0.16)), k.c)
      if (fin) for (const q of d.slice(1, 3)) g.line(a[0], a[1] + 0.05, q[0] * 0.97, q[1] - 0.03, teint(0, -0.35), 0.017)
    } else if (!triste) {
      // Une seule aile ouverte au repos, les deux en joie ; vue de dos, elle change de côté.
      for (let j = -1; j < 2; j += 2) {
        if (!joie && j !== ouverte) continue
        if (fin) griffe(pg[0] * j, pg[1], j)
        B([[0, -0.1], [0.12, -0.12], pg].concat(feston(doigts, pg[0], pg[1], 0.17), [[0, 0.3]]).map((q) => [q[0] * j, q[1]]), k.c)
        if (fin) for (const q of doigts.slice(1, 3)) g.line(pg[0] * j, pg[1] + 0.05, q[0] * 0.97 * j, q[1] - 0.035, teint(0, -0.35), 0.017)
      }
    } else {
      // Triste, les ailes pendent mais dépassent du manteau : sans elles, la robe fermée ne disait plus la chauve-souris.
      for (let j = -1; j < 2; j += 2) {
        if (fin) griffe(j * 0.4, -0.06, j)
        B([[0.1, -0.1], [0.4, -0.08]].concat(feston([[0.53, 0.2], [0.45, 0.36], [0.2, 0.36]], 0.34, 0, 0.16)).map((q) => [q[0] * j, q[1]]), teint(0.12, -0.16))
        if (fin) g.line(j * 0.4, -0.02, j * 0.44, 0.31, teint(0, -0.45), 0.017)
      }
    }

    if (!dos) O(sd ? 0.05 : 0, 0.14, 0.14, 0.19, k.dk, !fin)
    // Aile drapée devant le corps comme un pan de manteau ; triste, les deux se referment.
    if (!sd && !joie) for (let j = -1; j < 2; j += 2) {
      if (!triste && j === ouverte) continue
      const x = triste ? 0 : -0.05
      B([[x, -0.04], [0.2, -0.13], [0.31, 0.04]].concat(feston([[0.36, 0.35 - v], [0.2, 0.39 - v], [x + 0.01, 0.35]], 0.2, 0, 0.14)).map((q) => [q[0] * j, q[1]]), fin ? k.c : k.ton(0.15))
    }

    const hx = sd ? 0.08 : 0, chute = triste ? 0.16 : 0
    // NOTE 2026-12 : de face, l'oreille triste tombe le long de la joue ; couchée à l'horizontale, elle rappelait un héros de film (K1).
    for (let j = -1; j < 2; j += 2) {
      B(sd ? [[-0.09 + j * 0.07, -0.28], [-0.2 + j * 0.07 - chute * 0.8, -0.63 + chute], [-0.04 + j * 0.08, -0.5 + chute * 0.6], [0.07 + j * 0.06, -0.28]]
        : triste ? [[j * 0.04, -0.34], [j * 0.2, -0.41], [j * 0.33, -0.29], [j * 0.33, -0.01], [j * 0.18, -0.15]]
          : [[j * 0.03, -0.32], [j * 0.12, -0.5], [j * 0.29, -0.64], [j * 0.29, -0.4], [j * 0.19, -0.18]], fin ? k.c : k.ton(-0.4))
      if (det && !dos && !sd) g.poly(triste ? [[j * 0.2, -0.35], [j * 0.285, -0.27], [j * 0.305, -0.08], [j * 0.21, -0.17]] : [[j * 0.09, -0.34], [j * 0.15, -0.48], [j * 0.255, -0.57], [j * 0.24, -0.38], [j * 0.17, -0.27]], teint(-0.4, -0.4))
    }
    // Jabot en une pointe et deux pans, sous la tête ; de dos, on en voit le col.
    B([[-0.17, -0.06], [0.17, -0.06], [0.21, 0.04], [0.1, 0.05], [0, 0.17], [-0.1, 0.05], [-0.21, 0.04]].map((q) => [q[0] * (sd ? 0.85 : 1) + hx, dos ? q[1] * 0.8 : q[1]]), k.lt)
    if (sd) B([[0.2, -0.3], [0.4, -0.16], [0.24, -0.06]], k.c)
    O(hx, -0.2, 0.22, 0.18, k.c)
    if (dos) return
    const mx = hx + (sd ? 0.17 : 0)
    if (sd) g.circle(0.385, -0.16, 0.028, k.N)
    // Loup sombre : il détache les yeux d'or, même sur la robe Citron.
    if (sd) g.poly(k.lisse([[-0.09, -0.35], [0.1, -0.3], [0.24, -0.35], [0.3, -0.22], [0.22, -0.1], [0.12, -0.13], [0, -0.09], [-0.09, -0.2]], 1), k.dk)
    else g.poly(k.lisse([[-0.215, -0.35], [-0.09, -0.32], [0, -0.24], [0.09, -0.32], [0.215, -0.35], [0.225, -0.17], [0.12, -0.085], [0, -0.17], [-0.12, -0.085], [-0.225, -0.17]], 1), k.dk)
    k.E(hx - (sd ? 0.03 : 0), -0.23, 0.08, 0.105, { fin: joie ? 0.12 : 0.42, trait: k.soot ? k.lt : k.N, lueur: k.soot ? k.dk : '#ffe88f' })
    if (fin) {
      if (joie) k.bouche(hx, -0.105, 0.13)
      else g.path(triste ? [[mx - 0.07, -0.05], [mx, -0.08], [mx + 0.07, -0.05]] : [[mx - 0.08, -0.105], [mx, -0.08], [mx + 0.08, -0.105]], k.N, 0.02, false)
      const cy = triste ? -0.07 : -0.095
      for (let j = -1; j < 2; j += 2) g.poly([[mx + j * 0.045 - 0.018, cy], [mx + j * 0.045 + 0.018, cy], [mx + j * 0.045, cy + 0.06]], k.W)
      // Croissant : deux arcs de même corde.
      B(k.A(hx, 0.075, 0.055, 0.055, 0.3 * k.P, 1.7 * k.P, 10, k.A(hx + 0.03, 0.075, 0.035, 0.042, 1.62 * k.P, 0.38 * k.P, 8)), k.or)
    }
  }
})
  })()
  ;(function () {
// Ombrage : rôdeur encapuchonné, un croissant d'or au front, visage de nuit où luisent deux fentes, écharpe sans fin.
// Côtés courbes et sommets vifs : [x, y] tire droit, [x, y, cx, cy] courbe vers le sommet suivant ; ouvert : sans retour.
const trait = (s, n, ouvert) => {
  const l = []
  for (let i = 0; i < s.length; i++) {
    const p = s[i], q = s[(i + 1) % s.length]
    if (p.length < 4 || (ouvert && i === s.length - 1)) { l.push([p[0], p[1]]); continue }
    for (let j = 0; j < n; j++) {
      const t = j / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t
      l.push([a * p[0] + b * p[2] + c * q[0], a * p[1] + b * p[3] + c * q[1]])
    }
  }
  return l
}
const mir = (l, j) => l.map((p) => [p[0] * j, p[1]])
/*
 * Pan d'écharpe le long d'une courbe q = [x0, y0, cx, cy, x1, y1], qui s'élargit jusqu'à un bout coupé en biais. L'onde court du
 * cou vers la pointe ; sa part fixe reste quand l'écran réduit les mouvements : le tissu flotte même figé.
 */
const pan = (k, q, l, ph, galon) => {
  const n = k.det > 1 ? 14 : 7
  const bord = (f, s) => {
    const r = 1 - f, x = r * r * q[0] + 2 * r * f * q[2] + f * f * q[4], y = r * r * q[1] + 2 * r * f * q[3] + f * f * q[5]
    const dx = r * (q[2] - q[0]) + f * (q[4] - q[2]), dy = r * (q[3] - q[1]) + f * (q[5] - q[3]), d = Math.hypot(dx, dy) || 1
    const v = (Math.sin(f * 8.5 + ph) * 0.075 + k.idle(0.6, ph - f * 5) * 0.028) * f + l * (0.5 + 0.8 * f * (1.7 - f)) * s
    return [x - dy / d * v, y + dx / d * v]
  }
  const a = [], b = []
  for (let i = 0; i <= n; i++) { a.push(bord(i / n, -1)); b.push(bord(i / n, 1)) }
  k.B(a.concat(b.slice(0, k.det > 1 ? -3 : -1).reverse()), k.det > 1 ? k.c : k.ton((q[1] + q[5]) / 2))
  // Un seul galon d'or, plus large sur le terrain.
  if (galon && k.det) { const f = 0.62, h = f + (k.det > 1 ? 0.08 : 0.15); k.g.poly([bord(f, -1), bord(h, -1), bord(h, 1), bord(f, 1)], k.or) }
}
// Sabre : fourreau de nuit, garde d'or, poignée ; de la pointe (x0, y0) au pommeau (x1, y1).
const sabre = (k, x0, y0, x1, y1) => {
  const f = 0.68, gx = x0 + (x1 - x0) * f, gy = y0 + (y1 - y0) * f, d = Math.hypot(x1 - x0, y1 - y0), nx = (y0 - y1) / d * 0.065, ny = (x1 - x0) / d * 0.065
  k.g.line(x0, y0, x1, y1, k.N, 0.08)
  if (k.det < 2) return
  k.g.line(gx - nx, gy - ny, gx + nx, gy + ny, k.or, 0.032)
  k.g.circle(x1, y1, 0.034, k.or)
}
SKIN('ombrage', {
  haut: -0.4, ventre: 0.23, tilt: 0.09,
  dessine(k) {
    const { g, c, lt, sd, dos, w, B } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', grand = k.det > 1
    const n = grand ? 6 : 3, nuit = k.mix(k.N, k.dk, 0.6), manteau = k.mix(k.dk, k.N, 0.2), regard = k.soot ? k.fer : k.mix(lt, k.W, 0.7)
    const jambe = (x, l, q) => g.path([[x, 0.2], [x * 1.25, l], [x * 1.25 + q, l]], nuit, 0.075, false)
    // Cendres d'ombre qui se détachent du manteau, derrière lui.
    k.braises(sd ? -0.2 : 0, 0.36, 0.9, 0.7, 3, lt)
    if (sd) {
      pan(k, triste ? [-0.06, 0.06, -0.34, 0.0, -0.36, 0.38] : [-0.06, 0.06, -0.36, 0.2, -0.5, joie ? -0.1 : 0.16], 0.05, 1.8)
      pan(k, triste ? [-0.06, 0.04, -0.2, 0.0, -0.24, 0.36] : joie ? [-0.06, 0.02, -0.4, 0.06, -0.44, -0.54] : [-0.06, 0.02, -0.36, 0.08, -0.5, -0.24], 0.06, 0, true)
      for (const j of [-1, 1]) jambe(j * 0.05 + j * w * 0.1, 0.39, 0.09)
      B(trait([[-0.06, 0.04, -0.14, 0.14], [-0.22, 0.34], [-0.1, 0.29], [-0.03, 0.37], [0.04, 0.29], [0.15, 0.34, 0.17, 0.18], [0.14, 0.04]], n), manteau)
      sabre(k, -0.36, 0.33, 0.3, 0.16)
      B(trait([[-0.12, 0.06, -0.1, -0.22], [-0.36, -0.42, -0.14, -0.53], [0.14, -0.46, 0.26, -0.42], [0.32, -0.26, 0.26, -0.18], [0.24, -0.02, 0.2, 0.06], [0.12, 0.1]], n), c)
      g.poly(trait([[0.15, -0.3, 0.24, -0.32], [0.29, -0.26, 0.24, -0.18], [0.22, 0.02], [0.12, 0.02, 0.02, -0.14]], n), k.N)
      if (k.det) B(trait([[0.24, -0.34, 0.27, -0.52], [0.1, -0.64, 0.17, -0.5], [0.13, -0.38]], n), k.or)
      B(trait([[-0.14, 0.02, 0.02, 0.06], [0.22, -0.02, 0.27, 0.08], [0.18, 0.12, 0.0, 0.2], [-0.13, 0.13, -0.22, 0.08]], n), c)
      if (k.soot) g.line(0.14, -0.12, 0.23, -0.12, regard, 0.03)
      else if (joie) g.path([[0.13, -0.1], [0.18, -0.17], [0.23, -0.1]], regard, 0.035, false)
      else g.poly(triste ? [[0.12, -0.08], [0.23, -0.15], [0.21, -0.08], [0.15, -0.05]] : [[0.1, -0.19], [0.25, -0.12], [0.22, -0.07], [0.14, -0.1]], regard)
      return
    }
    // Le vent souffle d'un seul côté : deux pans du même bord se lisent comme une écharpe, un de chaque bord comme des bras.
    // De dos, ils partent d'un nœud à la nuque et retombent : levé derrière la capuche, le pan se lisait comme une épée.
    const s = dos ? -1 : 1
    const voile = () => {
      if (dos) {
        pan(k, triste ? [s * 0.04, 0.08, s * 0.2, 0.1, s * 0.2, 0.4] : [s * 0.04, 0.08, s * 0.32, 0.06, s * 0.34, 0.34], 0.055, 4.4)
        pan(k, triste ? [s * 0.04, 0.06, s * 0.34, 0.02, s * 0.36, 0.38] : [s * 0.04, 0.05, s * 0.36, -0.1, s * 0.5, joie ? 0.02 : 0.2], 0.062, 3, true)
        return
      }
      pan(k, triste ? [s * 0.1, 0.08, s * 0.24, 0.1, s * 0.24, 0.38] : [s * 0.08, 0.1, s * 0.4, 0.08, s * 0.47, joie ? 0.08 : 0.3], 0.05, 1.2)
      pan(k, triste ? [s * 0.1, 0.06, s * 0.36, 0.04, s * 0.38, 0.38] : [s * 0.08, 0.06, s * 0.5, 0.12, s * 0.42, joie ? -0.6 : -0.54], 0.062, 0, true)
    }
    if (!dos) {
      voile()
      if (!joie) for (const j of [-1, 1]) sabre(k, -j * 0.16, 0.2, j * 0.34, -0.36)
      else {
        // Joie : le sabre est tiré, lame au ciel.
        B(trait([[-0.34, -0.12, -0.34, -0.4], [-0.47, -0.62, -0.46, -0.36], [-0.4, -0.11]], n), k.mix(k.fer, k.W, 0.6))
        g.line(-0.45, -0.1, -0.29, -0.13, k.or, 0.05)
      }
      if (k.pose) for (const j of [-1, 1]) k.L(joie ? [[j * 0.1, 0.12], [j * 0.3, 0.1], [j * 0.37, -0.06]] : [[j * 0.1, 0.1], [j * 0.2, 0.18], [j * 0.17, 0.3]], manteau, 0.09)
    }
    for (const j of [-1, 1]) jambe(j * 0.09, 0.395 - Math.max(0, j * w) * 0.08, j * 0.06)
    B(k.M(trait([[0, 0], [0.15, 0.02, 0.2, 0.14], [0.27, 0.35], [0.17, 0.28], [0.1, 0.35], [0.05, 0.28], [0, 0.3]], n, true)), manteau)
    // Tabard à la couleur du joueur : le numéro de place s'y lit.
    if (!dos) B(k.M([[0, 0.05], [0.12, 0.05], [0.115, 0.3], [0, 0.37]]), k.det > 1 ? c : k.ton(0.22), !k.det)
    if (dos) for (const j of [-1, 1]) sabre(k, -j * 0.24, 0.32, j * 0.3, -0.22)
    const croissant = () => B(k.M(trait([[0, -0.42, 0.15, -0.44], [0.24, -0.64, 0.24, -0.34], [0, -0.31]], n, true)), k.or)
    // De dos, le croissant passe derrière la capuche : seules ses deux pointes d'or dépassent, et le signent.
    if (dos) croissant()
    // Capuche à arêtes : pointe au front, joues droites.
    B(k.M(trait([[0, dos ? -0.44 : -0.42, 0.12, -0.42], [0.21, -0.28, 0.28, -0.14], [0.21, 0.02, 0.1, 0.1], [0, 0.1]], n, true)), c)
    if (dos) { if (grand) g.line(0, -0.36, 0, 0.0, k.dk, 0.018) } else {
      g.poly(k.M(trait([[0, -0.24], [0.13, -0.28, 0.2, -0.2], [0.16, -0.02, 0.1, 0.06], [0, 0.06]], n, true)), k.N)
      for (const j of [-1, 1]) {
        if (k.soot) g.line(j * 0.04, -0.09, j * 0.13, -0.11, regard, 0.03)
        else if (joie) g.path([[j * 0.03, -0.08], [j * 0.08, -0.15], [j * 0.13, -0.08]], regard, 0.035, false)
        else g.poly(mir(triste ? [[0.03, -0.15], [0.14, -0.08], [0.1, -0.05], [0.04, -0.09]] : [[0.02, -0.09], [0.15, -0.19], [0.135, -0.1], [0.06, -0.05]], j), regard)
      }
    }
    B(k.M(trait([[0, 0.03, 0.1, 0.04], [0.19, -0.03, 0.25, 0.05], [0.17, 0.11, 0.08, 0.17], [0, 0.17]], n, true)), c)
    if (dos) { voile(); B([[0, -0.04], [0.085, 0.05], [0, 0.14], [-0.085, 0.05]], lt) } else croissant()
  }
})
  })()
  ;(function () {
// Piaf : poire de plumes ébouriffées, huppe en éventail à bouts clairs, long bec fin d'oiseau des marais.
// Corps en poire et bec recourbé, jamais une boule nue à bec court : celle-là appartient à un jeu connu (K1).
const CORPS = [[0, -0.37], [0.12, -0.35], [0.23, -0.21], [0.25, -0.06], [0.35, 0.04], [0.31, 0.09], [0.37, 0.17], [0.27, 0.19], [0.21, 0.29], [0.07, 0.3]]
const AILE = [[-0.05, -0.04], [0.06, -0.03], [0.13, 0.11], [0.1, 0.16], [0.12, 0.25], [0.05, 0.24], [0.02, 0.33], [-0.05, 0.2]]
// Plume en feuille, de sa base (x, y) à la longueur l, large de e, penchée de ang vers la droite.
const plume = (x, y, l, e, ang) => {
  const ca = Math.cos(ang), sa = Math.sin(ang)
  return (f0) => [[-0.35, f0], [-1, 0.62], [-0.75, 0.9], [0, 1.06], [0.75, 0.9], [1, 0.62], [0.35, f0]].map((p) => [x + p[0] * e * ca + p[1] * l * sa, y + p[0] * e * sa - p[1] * l * ca])
}
SKIN('piaf', {
  haut: -0.4, ventre: 0.16, tilt: 0.08,
  dessine(k) {
    const { g, c, sd, w, B } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', grand = k.det > 1
    // Aile articulée à l'épaule : pendante en triste, battante en joie.
    const aile = (j, ang) => {
      const ca = Math.cos(ang), sa = Math.sin(ang)
      B(k.lisse(AILE.map((p) => [j * (0.24 + p[0] * ca - p[1] * sa), -0.06 + p[0] * sa + p[1] * ca]), 1), k.det === 1 ? k.ton(0.05) : c)
    }
    const pattes = () => {
      for (let j = -1; j < 2; j += 2) {
        const l = 0.4 - Math.max(0, j * w) * 0.09, x = j * 0.11 + (sd ? j * w * 0.05 : 0)
        k.L([[x, 0.24], [x, l], [x - (sd ? 0.03 : 0.07), l + 0.015], [x, l], [x + (sd ? 0.1 : 0.07), l + 0.015]], k.or, 0.04, !grand)
      }
    }
    k.U(pattes)
    if (sd) k.U(() => { for (let i = grand ? 0 : 1; i < 2; i++) B(plume(-0.24, 0.12, 0.26, 0.06, -1.15 - i * 0.45)(0), c) })
    else for (let j = -1; j < 2; j += 2) aile(j, joie ? -2.35 + k.idle(2.4, 0) * 0.25 : triste ? -0.02 : -0.55)
    // Huppe : couchée en triste, en éventail sinon ; de profil elle part vers l'arrière.
    const v = k.idle(0.5, 1) * 0.04, h = []
    // Ordre de pose : les bords d'abord, la plume du milieu devant.
    for (const q of grand ? [-1, 1, -0.5, 0.5, 0] : [-1, 1, 0]) {
      const a = (sd ? -0.55 + q * 0.75 : q * 0.95) * (triste ? 1.7 : 1) - (triste && sd ? 0.2 : 0) + v
      h.push(plume((sd ? -0.07 : 0) + q * 0.09, -0.27 + Math.abs(q) * 0.05, 0.35 - Math.abs(q) * 0.03, 0.065, a))
    }
    k.U(() => { for (const p of h) B(p(0), k.det === 1 ? k.ton(-0.4) : c) })
    if (grand) for (const p of h) g.poly(p(0.72), k.lt)
    B(k.lisse(k.M(CORPS), 1), c)
    if (k.dos) {
      k.U(() => { for (let i = -1; i < 2; i++) B(plume(i * 0.07, 0.14, -0.24, 0.055, -i * 0.35)(0), c) })
      return
    }
    const bx = sd ? 0.1 : 0
    g.ellipse(bx * 0.8, 0.13, 0.19, 0.14, k.lt)
    if (grand) g.path([-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12].map((x, i) => [bx * 0.8 + x, 0.2 + (i & 1) * 0.035]), k.ton(0.1), 0.018, false)
    if (sd) {
      const o = joie ? 0.06 : 0
      if (joie) B([[0.22, -0.08], [0.44, 0.06], [0.22, 0]], k.or)
      B(k.lisse([[0.2, -0.17 - o], [0.38, -0.15 - o], [0.59, 0 - o], [0.38, -0.05], [0.2, -0.02]], 1), k.or)
      if (grand && !joie) g.path([[0.24, -0.1], [0.36, -0.1], [0.47, -0.065]], k.e, 0.016, false)
      B(k.lisse([[-0.16, -0.04], [0.02, 0], [0.06, 0.1], [-0.08, 0.2], [-0.26, 0.21], [-0.24, 0.1]], 1), k.det ? c : k.dk, !k.det)
    } else {
      if (joie) { g.poly([[-0.07, -0.05], [0.07, -0.05], [0, 0.14]], k.N); B([[-0.045, 0.07], [0.045, 0.07], [0, 0.17]], k.or) }
      B(k.lisse([[-0.075, -0.09], [0.075, -0.09], [0.035, 0.04], [0, joie ? 0.06 : 0.17], [-0.035, 0.04]], 1), k.or)
      if (grand) g.line(-0.025, -0.06, -0.01, 0.05, k.feu2, 0.018)
    }
    k.E(0, -0.17, 0.09, 0.115)
    if (grand && !triste && !k.soot && (k.t + k.seed * 0.7) % 3.4 >= 0.12) for (let j = -1; j < 2; j += 2) g.circle(sd ? 0.087 + j * 0.069 + 0.02 : j * 0.115 - 0.02, -0.17, 0.02, k.W)
  }
})
  })()
  ;(function () {
// Pincor : crabe cuirassé, une pince énorme cerclée de fer et l'autre toute petite, visière rivetée, yeux sur tiges.
SKIN('pincor', {
  haut: -0.34, ventre: 0.17, tilt: 0.05, ombre: 0.46,
  dessine(k) {
    const { g, sd, w, B, L, det } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', fin = det > 1
    const teint = (y, t) => k.mix(k.ton(y), t > 0 ? k.W : k.N, Math.abs(t))
    // Vu de dos, la grosse pince passe de l'autre côté : c'est toujours le même bras.
    const s = k.dos ? -1 : 1, bx = sd ? -0.13 : -0.12 * s, la = sd ? 0.8 : 0.82
    // NOTE 2026-12 : du fond paraît entre la pince et les yeux, et en petit elle est plus claire que la carapace ; collée derrière
    // la tête et du même ton, elle passait pour un chapeau.
    const yx = bx - (sd ? 0 : 0.03 * s)

    // Six pattes d'un seul trait qui repasse par les hanches : deux appels au lieu de douze.
    const pattes = []
    for (let j = -1; j < 2; j += 2) {
      const a = Math.max(0, j * w) * 0.08, b = Math.max(0, -j * w) * 0.08, h = [j * 0.2 + bx, 0.15]
      pattes.push(h, [j * 0.45, 0.12 - a], [j * 0.5, 0.38 - a], [j * 0.45, 0.12 - a], h, [j * 0.35, 0.2 - b], [j * 0.38, 0.42 - b], [j * 0.35, 0.2 - b], h, [j * 0.22, 0.27 - a], [j * 0.21, 0.42 - a], [j * 0.22, 0.27 - a], h)
    }
    L(pattes, k.dk, 0.036)

    // Pince pointée vers le haut, base en (x, y), envergure e ; f la retourne.
    const outil = (x, y, e, ang, f) => (p) => {
      const u = p[0] * e, v = p[1] * e, c = Math.cos(ang), q = Math.sin(ang)
      return [x + (u * c - v * q) * f, y + u * q + v * c]
    }
    const claque = joie ? 0.4 : triste ? 0 : 0.07 + 0.09 * Math.max(0, k.idle(0.45, 0))
    const gx = (sd ? (triste ? 0.27 : 0.065) : triste ? 0.3 : 0.32) * s, gy = triste ? 0.36 : (joie ? -0.12 + k.idle(2, 0) * 0.02 : -0.08 + k.idle(0.45, 1) * 0.01) + (sd && !triste ? 0.1 - w * 0.02 : 0)
    const px = -0.47 * s, py = triste ? 0.3 : joie ? -0.16 : 0

    // Bras d'un seul trait, d'une pince à l'autre, caché par la carapace.
    L(sd ? [[0, 0.08], [0.26, 0.1], [gx, gy]] : [[px, py], [-0.42 * s, 0.1], [0, 0.08], [0.36 * s, 0.09], [gx, gy]], k.dk, 0.07)
    if (!sd) {
      const o = outil(px, py, 0.2, joie ? 0.15 : 0, -s)
      B([[0.18, 0], [-0.14, 0.02], [-0.46, -0.36], [-0.36, -0.76], [-0.06, -1.02], [-0.14, -0.7], [0, -0.46], [0.14, -0.66], [0.12, -0.94], [0.4, -0.7], [0.42, -0.34]].map(o), k.c)
    }
    {
      const o = outil(gx, gy, triste ? 0.46 : 0.49, triste ? 0.55 : sd ? 1.3 : 0.03, s), ca = Math.cos(claque), sa = Math.sin(claque)
      const pince = fin ? k.c : k.mix(k.ton(gy - 0.2), k.W, 0.18)
      const doigt = (p) => { const u = p[0] - 0.2, v = p[1] + 0.34; return o([0.2 + u * ca - v * sa, -0.34 + u * sa + v * ca]) }
      B([[0.02, -0.36], [0.3, -0.24], [0.44, -0.42], [0.42, -0.7], [0.12, -0.99], [0.2, -0.74], [0.11, -0.56]].map(doigt), pince)
      B([[0.2, 0], [-0.14, 0.02], [-0.36, -0.12], [-0.45, -0.42], [-0.38, -0.76], [-0.08, -1.04], [-0.16, -0.78], [-0.13, -0.56], [0.04, -0.42], [0.3, -0.3], [0.32, -0.1]].map(o), pince)
      if (fin) {
        // Une pointe d'os, un reflet le long du dos de la pince.
        g.poly([[-0.3, -0.87], [-0.08, -1.04], [-0.15, -0.8]].map(o), k.os)
        g.poly([[-0.39, -0.42], [-0.32, -0.7], [-0.25, -0.7], [-0.31, -0.42], [-0.3, -0.2], [-0.35, -0.2]].map(o), teint(gy - 0.2, 0.42))
      }
      // Bracelet de fer au poignet.
      if (det) B([[-0.24, 0.06], [-0.3, -0.12], [0, -0.17], [0.3, -0.12], [0.24, 0.06], [0, 0.03]].map(o), k.fer, !fin)
    }

    // Carapace à épines, et sa visière de fer.
    const ty = -0.25 + k.idle(0.45, 2) * 0.008
    g.path([[yx - 0.1, ty], [bx - 0.08, 0], [bx + 0.08, 0], [yx + 0.1, ty]], k.e, 0.09, false)
    B(k.M([[0, -0.17], [0.17, -0.15], [0.29, -0.08], [0.41, -0.07], [0.36, 0.02], [0.41, 0.1], [0.31, 0.14], [0.24, 0.25], [0.09, 0.31]]).map((p) => [p[0] * la + bx, p[1]]), k.c)
    if (det) B([[-0.3, -0.045], [-0.17, -0.13], [0, -0.15], [0.17, -0.13], [0.3, -0.045], [0.17, -0.055], [0, -0.02], [-0.17, -0.055]].map((p) => [p[0] * 0.86 + bx, p[1]]), k.fer, !fin)
    if (fin) {
      for (const x of [-0.14, 0, 0.14]) g.circle(x + bx, x ? -0.09 : -0.085, 0.017, k.N)
      // Au dos, deux sutures ; de face, le ventre reste nu.
      if (k.dos) for (let j = -1; j < 2; j += 2) g.path([[bx + j * 0.06, 0.02], [bx + j * 0.15, 0.09], [bx + j * 0.11, 0.2]], teint(0.1, -0.3), 0.017, false)
    }
    for (let j = -1; j < 2; j += 2) {
      const ex = yx + j * 0.1 * (sd ? 0.6 : 1) + (sd ? 0.082 : 0)
      if (k.dos) k.O(ex, ty, 0.08, 0.08, teint(-0.3, -0.1)); else g.ellipse(ex, ty, 0.08 + k.ol, 0.092 + k.ol, k.e)
    }
    k.E(yx, ty, 0.08, 0.1, { fin: joie ? 0.12 : 0.4 })
    if (!k.dos) {
      if (joie || triste) k.bouche(bx, 0.07, 0.17)
      else if (det) g.path([[-0.09, 0.05], [-0.04, 0.085], [0.05, 0.085], [0.11, 0.04]].map((p) => [p[0] + bx + (sd ? 0.12 : 0), p[1]]), k.N, fin ? 0.024 : 0.032, false)
    }
  }
})
  })()
  ;(function () {
// Piquant : cactus joufflu planté dans son pot, bras levés l'un plus haut que l'autre, fleur au sommet.
// Tronc et bras en un seul polygone : le dégradé les traverse sans raccord, pour le prix d'une seule forme.
const H = 0.078
// Bras du côté j (-1 ou 1), du haut vers le bas du tronc : racine à yr, coude à x, main à yt (plus haut : levé ; plus bas : ballant).
function bras(P, A, j, x, yr, yt, n) {
  const l = [], c = H * 1.7
  l.push([0.2, yr - H])
  if (yt < yr) {
    l.push([x - H - 0.03, yr - H], [x - H, yr - H - 0.03])
    A(x, yt, H, H, P, 2 * P, n, l)
    A(x + H - c, yr + H - c, c, c, 0, P / 2, 4, l)
  } else {
    A(x + H - c, yr - H + c, c, c, -P / 2, 0, 4, l)
    A(x, yt, H, H, 0, P, n, l)
    l.push([x - H, yr + H + 0.03], [x - H - 0.03, yr + H])
  }
  l.push([0.2, yr + H])
  return l.map((p) => [j * p[0], p[1]])
}
SKIN('piquant', {
  haut: -0.5, ventre: 0.28, tilt: 0.07,
  dessine(k) {
    const { g, P, A, w, sd, det } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', n = det > 1 ? 7 : 4, f = det > 1 ? 7 : 4
    const v = k.idle(joie ? 2 : 0.5, 0) * (joie ? 0.035 : 0.012), x = sd ? 0.34 : 0.4, s = sd ? 0.05 : 0
    k.U(() => { for (let j = -1; j < 2; j += 2) k.O(j * 0.12 + s, 0.385 - Math.max(0, j * w) * 0.08, 0.1, 0.045, k.lt) })
    const yd = joie ? -0.42 + v : triste ? 0.05 : -0.34 + v + w * 0.05, yq = joie ? -0.38 - v : triste ? 0.08 : -0.17 - v - w * 0.05
    // De profil, un seul bras, en grand et plus bas, vers l'avant ; l'autre n'est qu'un moignon derrière l'épaule. Le tronc penche.
    const vers = (p) => (sd ? [p[0] + 0.08 * (0.2 - p[1]), p[1]] : p)
    const avant = sd && !triste ? bras(P, A, 1, 0.41, 0.03, joie ? -0.38 + v : -0.18 + v + w * 0.05, n) : bras(P, A, 1, x, triste ? -0.1 : -0.04, yd, n)
    const arriere = sd ? A(-0.2, -0.12, 0.1, 0.085, 0.5 * P, 1.5 * P, n, []) : bras(P, A, -1, x, triste ? -0.06 : 0.01, yq, n).reverse()
    k.B(A(0, -0.3, 0.215, 0.215, -P / 2, 0, f, []).concat(avant, [[0.2, 0.2], [-0.2, 0.2]],
      arriere, A(0, -0.3, 0.215, 0.215, P, 1.5 * P, f, [])).map(vers), k.c)
    if (det) for (let j = -1; j < 2; j += 2) g.path([[j * 0.05 + s, -0.49], [j * 0.12 + s, -0.38], [j * 0.13 + s, 0.12]].map(vers), k.dk, det > 1 ? 0.014 : 0.022, false)
    // Épines : petits chevrons clairs, en grand seulement.
    if (det > 1) {
      const e = sd && !triste ? [[0.41, joie ? -0.35 : -0.15], [0.3, 0.05]] : [[x, yd + 0.03], [x - 0.03, 0.1 + yd * 0.4]]
      for (const p of [[0.17, 0.04], [-0.165, 0.02], ...e, [sd ? -0.24 : -x, sd ? -0.12 : yq + 0.03], [s, -0.4]]) {
        g.path([[p[0] - 0.022, p[1] - 0.02], [p[0], p[1] + 0.012], [p[0] + 0.022, p[1] - 0.02]], k.os, 0.015, false)
      }
    }
    // Pot de terre cuite, couleur fixe : il dit « cactus » même de loin.
    const terre = k.mix(k.feu, k.pierre, 0.35)
    k.B([[-0.24, 0.17], [0.24, 0.17], [0.18, 0.37], [-0.18, 0.37]], terre)
    k.R(-0.285, 0.1, 0.285, 0.19, k.mix(terre, k.os, 0.35), 0.035)
    if (det > 1) g.poly([[-0.225, 0.21], [-0.17, 0.21], [-0.135, 0.355], [-0.175, 0.355]], k.mix(terre, k.os, 0.35))
    // Fleur : épanouie en joie, couchée sur le côté en triste.
    const fx = triste ? 0.15 : (sd ? 0.13 : 0.03) + v, fy = triste ? -0.48 : -0.54, r = joie ? 0.075 : 0.06, rose = k.mix(k.rouge, k.os, 0.5)
    const petales = []
    for (let i = 0; i < 30; i++) { const b = i * P / 15, t = b - P / 2 + v * 3, q = r * (0.7 + 1.1 * Math.sqrt(Math.abs(Math.cos(2.5 * b)))); petales.push([fx + Math.cos(t) * q, fy + Math.sin(t) * q * 0.85]) }
    k.B(petales, rose)
    g.circle(fx, fy, 0.042, k.or)
    if (!k.dos && det > 1) for (let j = -1; j < 2; j += 2) g.ellipse(j * (sd ? 0.1 : 0.14) + s * 1.6, -0.09, 0.04, 0.025, rose)
    k.E(sd ? 0.03 : 0, -0.25, 0.085, 0.1)
    k.bouche(sd ? 0.02 : 0, -0.07, 0.13, true)
  }
})
  })()
  ;(function () {
// Rasoir : requin debout, trapu et large d'épaules, dont les nageoires et l'aileron finissent en lames d'acier.
// Côtés courbes et sommets vifs : [x, y] tire droit, [x, y, cx, cy] courbe vers le sommet suivant ; ouvert : sans retour.
const trait = (s, n, ouvert) => {
  const l = []
  for (let i = 0; i < s.length; i++) {
    const p = s[i], q = s[(i + 1) % s.length]
    if (p.length < 4 || (ouvert && i === s.length - 1)) { l.push([p[0], p[1]]); continue }
    for (let j = 0; j < n; j++) {
      const t = j / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t
      l.push([a * p[0] + b * p[2] + c * q[0], a * p[1] + b * p[3] + c * q[1]])
    }
  }
  return l
}
const mir = (l, j) => l.map((p) => [p[0] * j, p[1]])
// Rangée de dents en arc : de (-l, y) à (l, y), le milieu descend de creux ; h : longueur, négative vers le haut.
const dents = (x, y, l, creux, h, n) => {
  const o = []
  for (let i = 0; i <= n * 2; i++) {
    const f = i / n - 1
    o.push([x + f * l, y + creux * (1 - f * f) + (i & 1 ? h * (1 - 0.35 * f * f) : 0)])
  }
  for (let i = 6; i >= 0; i--) { const f = i / 3 - 1; o.push([x + f * l, y + creux * (1 - f * f) - Math.sign(h) * 0.02]) }
  return o
}
// Fil d'acier au bord extérieur d'une nageoire (premier côté de s) ; lame : la nageoire et son fil.
const acier = (k, s, j, n, fil) => {
  if (!k.det || (fil && k.det < 2)) return
  const a = s[0], b = s[1], m = fil || 0.05
  k.g.poly(mir(trait([a, [b[0], b[1], a[2] + (b[0] - a[2]) * 0.1 - m, a[3] + m]], n), j), k.mix(k.fer, k.W, 0.55))
}
const lame = (k, s, j, n, col, fil) => { k.B(mir(trait(s, n), j), col); acier(k, s, j, n, fil) }
SKIN('rasoir', {
  haut: -0.36, ventre: 0.22, tilt: 0.05,
  dessine(k) {
    const { g, c, lt, dk, sd, w, B } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', grand = k.det > 1
    const n = grand ? 6 : 3, oeil = k.soot ? k.fer : '#ffe27a', bat = k.idle(0.6, 0) * 0.02
    // Sur le terrain, une nageoire garde un seul ton : le budget va à la tête et aux dents.
    const nag = grand ? c : k.ton(0.1)
    const pied = (x, l, q) => g.path([[x, 0.24], [x, l], [x + q, l]], k.e, 0.1, false)
    if (sd) {
      B(trait([[-0.08, 0.1, -0.22, 0.3], [-0.36, 0.2 + bat, -0.38, 0.06], [-0.54, -0.1 + bat, -0.48, 0.14], [-0.42, 0.24 + bat, -0.5, 0.3], [-0.5, 0.4, -0.26, 0.42], [-0.02, 0.3]], n), nag)
      for (const j of [-1, 1]) pied(j * 0.07 + j * w * 0.1, 0.39, 0.1)
      lame(k, [[-0.34, -0.62, -0.36, -0.3], [-0.24, 0.0], [0.06, -0.28, -0.16, -0.5]], 1, n, nag, -0.075)
      B(trait([[-0.2, -0.1, -0.3, 0.1], [-0.16, 0.3, 0, 0.36], [0.14, 0.3, 0.24, 0.16], [0.18, 0]], n), c)
      if (k.det) g.poly(trait([[0.17, 0.04], [0.15, 0.28, 0.02, 0.33], [-0.02, 0.29, 0.1, 0.2], [0.06, 0.04]], n), lt)
      // Gueule ouverte : le palais et la mâchoire, puis les dents dans l'angle.
      B(trait([[-0.24, 0.04, -0.3, -0.38], [0.08, -0.4, 0.36, -0.42], [0.56, -0.2, 0.44, -0.12], [0.3, -0.13], [0.12, -0.06], [0.4, 0.06, 0.38, 0.13], [0.24, 0.14, 0, 0.16]], n), c)
      g.poly([[0.46, -0.13], [0.3, -0.13], [0.12, -0.06], [0.36, 0.05]], k.rouge)
      if (k.det) k.dents(0.17, 0.47, -0.125, 0.075, 4)
      if (grand) { k.dents(0.18, 0.38, 0.045, -0.06, 3); for (let i = 0; i < 3; i++) g.path([[-0.04 - i * 0.055, -0.14], [-0.065 - i * 0.055, -0.06], [-0.04 - i * 0.055, 0.02]], k.e, 0.016, false) }
      lame(k, joie ? [[-0.1, 0.12, 0.02, 0.4], [0.46, 0.22, 0.2, 0.26], [0.1, 0.1]] : [[-0.1, 0.1, -0.3, 0.18], [-0.2, 0.4 + bat, -0.1, 0.24], [0.08, 0.13]], 1, n, nag)
      g.poly([[0.1, -0.3], [0.3, -0.24], [0.27, -0.17], [0.16, -0.16], [0.04, -0.21]], k.e)
      k.E(0.2, -0.225, 0.058, 0, { fixe: true, fin: 0.6, lueur: oeil, trait: lt })
      return
    }
    // Caudale en croissant, dressée d'un seul côté : elle dit le poisson avant même qu'on voie les dents.
    const caudale = (x, y, e) => B(trait([[-0.16, 0.12, 0.0, 0.06], [0.0, -0.06, 0.02, -0.24], [0.17, -0.37, 0.09, -0.14], [0.06, 0.0, 0.08, 0.14], [0.19, 0.28, 0.02, 0.26], [-0.13, 0.2]], n).map((p) => [x + p[0] * e, y + p[1] * e + bat]), nag)
    if (!k.dos) caudale(0.37, triste ? 0.16 : 0.04, 0.95)
    const l1 = 0.39 - Math.max(0, w) * 0.08, l2 = 0.39 - Math.max(0, -w) * 0.08
    g.path([[-0.18, l2], [-0.11, l2], [-0.11, 0.26], [0.11, 0.26], [0.11, l1], [0.18, l1]], k.e, 0.1, false)
    // Aileron : un triangle franc, au bord arrière creusé ; triste, il se couche.
    const aileron = (bas, l, col) => B(trait(triste ? [[-l, bas, -0.08, -0.5], [0.26, -0.48, 0.12, -0.42], [l, bas]] : [[-l, bas, -0.07, -0.5], [0.05, -0.645, 0.0, -0.42], [l, bas]], n), col)
    if (!k.dos) aileron(-0.28, 0.16, nag)
    // Les deux nageoires d'un seul trait : ce qui les relie passe derrière le corps.
    const s = joie ? [[0.14, 0.1, 0.52, 0.1], [0.54, -0.5, 0.34, -0.14], [0.14, -0.04]] : triste ? [[0.14, -0.02, 0.44, -0.02], [0.3, 0.38, 0.3, 0.2], [0.14, 0.12]] : [[0.16, -0.04, 0.62, -0.14], [0.45, 0.37 + bat, 0.4, 0.08], [0.14, 0.14]]
    B(k.M(trait(s, n)), nag)
    for (const j of [-1, 1]) acier(k, s, j, n)
    B(k.M(trait([[0, 0], [0.22, 0, 0.21, 0.16], [0.15, 0.29, 0.08, 0.32], [0, 0.32]], n, true)), c)
    if (!k.dos && k.det) g.poly(k.M([[0, 0.05], [0.15, 0.05], [0.11, 0.27], [0, 0.29]]), lt)
    B(k.M(trait([[0, -0.4, 0.17, -0.4], [0.25, -0.25, 0.29, -0.17], [0.34, -0.07, 0.29, 0.07], [0.14, 0.12, 0.08, 0.14], [0, 0.14]], n, true)), c)
    if (k.dos) {
      // De dos : les ouïes, l'aileron planté sur l'échine, la queue qui balaie d'un côté.
      if (grand) for (const j of [-1, 1]) for (let i = 0; i < 3; i++) g.poly(mir([[0.3 - i * 0.03, -0.09 - i * 0.09], [0.16 - i * 0.01, -0.03 - i * 0.09], [0.29 - i * 0.03, -0.04 - i * 0.09]], j), dk)
      caudale(0.3, 0.13, 1.05)
      aileron(-0.02, 0.19, dk)
      return
    }
    const y = triste ? 0.05 : -0.1, creux = triste ? -0.1 : 0.05, fond = joie ? 0.3 : triste ? -0.02 : 0.2
    g.poly(trait([[-0.28, y, 0, y + creux * 2], [0.28, y, 0, y + fond * 1.9 - 0.06]], 8), k.N)
    if (k.det) g.poly(dents(0, y, 0.26, creux, triste ? 0.05 : 0.08, grand ? 7 : 5), k.os)
    if (grand && !triste) g.poly(dents(0, y + 0.01, 0.2, fond - 0.05, -0.055, 5), k.os)
    // Loup sombre : l'œil jaune y luit sur les dix couleurs, Citron comprise.
    g.poly(k.M(triste ? [[0, -0.24], [0.12, -0.28], [0.23, -0.19], [0.21, -0.12], [0.1, -0.13], [0, -0.17]] : [[0, -0.21], [0.09, -0.24], [0.2, -0.29], [0.24, -0.2], [0.19, -0.13], [0.1, -0.13], [0, -0.17]]), k.e)
    k.E(0, -0.195, 0.058, 0.14, { fin: 0.7, lueur: oeil, trait: lt })
    // Museau en coin, clair, qui avance entre les yeux.
    const m = triste ? 0.02 : 0
    if (k.det) B(k.M([[0.025, -0.25 + m], [0.1, -0.09 + m], [0.055, -0.045 + m]]), lt, true)
    if (grand) for (const j of [-1, 1]) g.line(j * 0.035, -0.095 + m, j * 0.055, -0.075 + m, k.N, 0.017)
  }
})
  })()
  ;(function () {
// Solaris : phénix couronné d'un soleil, ailes levées dont chaque plume finit en flamme, traîne de feu, serres d'or.
// Aile en éventail autour de l'épaule (x, y) : n plumes de l'angle a0 à a1 (0 : à l'horizontale, négatif : vers le haut),
// à l'échelle q. Chaque plume a la pointe en avant et le ventre rond, comme une flamme couchée.
function aile(x, y, a0, a1, n, q) {
  const l = [[x - 0.05, y - 0.08 * q]], pas = (a1 - a0) / n
  for (let i = 0; i < n; i++) {
    const a = a0 + pas * i, r = Math.min(0.62 - i * 0.03, 0.45 / Math.max(0.1, Math.cos(a))) * q
    for (const [d, f] of [[0, 1], [0.35, 0.87], [0.68, 0.74], [0.95, 0.54]]) l.push([x + Math.cos(a + pas * d) * r * f, y + Math.sin(a + pas * d) * r * f])
  }
  l.push([x + 0.02, y + 0.2 * q])
  return l
}
// Couronne de rayons, longs et courts en alternance.
function rayons(x, y, r, R, n, rot) {
  const l = []
  for (let i = 0; i < 2 * n; i++) { const t = rot + i * Math.PI / n, q = i & 1 ? r : i % 4 ? R * 0.82 : R; l.push([x + Math.cos(t) * q, y + Math.sin(t) * q]) }
  return l
}
const gauche = (pts) => pts.map((p) => [-p[0], p[1]])

SKIN('solaris', {
  haut: -0.42, ventre: 0.18, tilt: 0.07, ombre: 0.34,
  dessine(k) {
    const { g, w, B, M, P } = k, grand = k.det > 1, joie = k.pose === 'joie', triste = k.pose === 'triste'
    const bat = k.idle(joie ? 1.6 : 0.45, 0) * (joie ? 0.12 : 0.05), q = k.idle(0.6, 0) * 0.03
    // Soleil derrière la tête : il tourne lentement, et se couche de chagrin.
    const hx = k.sd ? 0.16 : 0, sol = triste ? 0.24 : 0.36 + k.idle(0.5, 1) * 0.01, tour = -P / 2 + k.tour(0.05) * P / 3
    const soleil = () => {
      B(rayons(hx, -0.29, sol * 0.58, sol, 12, tour), k.or)
    }
    const huppe = (x, s) => { if (grand) for (let i = -1; i < 2; i++) k.flamme(x + i * 0.06, -0.38, 0.12, (i ? 0.19 : 0.25) * (triste ? 0.6 : 1), i * 0.5 + s) }
    const serre = (x, l, s) => {
      const p = [[x * 0.9, 0.24], [x, l - 0.05], [x + s * 0.08, l]]
      if (grand) g.path(p, k.e, 0.045 + 2 * k.ol, false)
      g.path(p, k.or, grand ? 0.045 : 0.07, false)
    }
    // Aile : liseré de flamme, or, puis plumes à la couleur du joueur, sans nervure (E53).
    const plumes = (f, x, y, a0, a1) => {
      B(f(aile(x, y, a0, a1, 4, 1)), k.feu)
      if (grand) g.poly(f(aile(x, y, a0 + 0.03, a1, 4, 0.9)), k.feu2)
      B(f(aile(x, y, a0 + 0.06, a1, 4, 0.82)), k.c, true)
    }
    // Plume de traîne : elle roule au sol comme une vague de feu.
    const VAGUE = [[0.06, 0.1], [0.18, 0.3], [0.32, 0.33], [0.41, 0.22 + q], [0.46, 0.34 + q], [0.36, 0.42], [0.2, 0.39], [0, 0.33]]
    // De part et d'autre, une seule forme sur le terrain ; adoucie en grand.
    const rond = (l) => (grand ? k.lisse(l) : l)
    const vague = [[0.1, 0.2], [0.18, 0.33], [0.33, 0.36], [0.4, 0.29 + q], [0.4, 0.35 + q], [0.33, 0.39], [0.18, 0.37]]
    if (k.sd) {
      k.braises(-0.2, 0.1, 0.7, 0.7, 4)
      soleil(); huppe(0.13, -0.45)
      B(rond([[0.02, 0.1], [-0.2, 0.04], [-0.4, 0.14], [-0.5, -0.06 + q], [-0.55, 0.12 + q], [-0.46, 0.27], [-0.54, 0.31], [-0.42, 0.4], [-0.16, 0.38], [0.06, 0.28]]), k.feu)
      if (grand) g.poly(rond([[0.0, 0.18], [-0.2, 0.26], [-0.4, 0.2], [-0.49, 0.06 + q], [-0.49, 0.14 + q], [-0.4, 0.29], [-0.44, 0.34], [-0.16, 0.34]]), k.feu2)
      serre(-0.02 - w * 0.08, 0.41, 1); serre(0.1 + w * 0.08, 0.41, 1)
      B(k.lisse([[0.06, -0.36], [0.2, -0.45], [0.33, -0.34], [0.28, -0.16], [0.28, 0.06], [0.16, 0.28], [-0.06, 0.3], [-0.24, 0.16], [-0.04, 0.0], [0.05, -0.16]], 2), k.c)
      if (grand) g.path([[0.07, -0.12], [0.17, -0.06], [0.27, -0.11]], k.or, 0.04, false)
      plumes(gauche, -0.02, 0.06, (triste ? 0.1 : joie ? -1.5 : -1.2) + bat, (triste ? 0.9 : 0.25) + bat)
      g.poly([[0.13, -0.36], [0.34, -0.3], [0.33, -0.2], [0.2, -0.21]], k.e)
      B([[0.31, -0.31], [0.39, -0.29], [0.44, -0.22], [0.42, -0.14], [0.37, -0.19], [0.3, -0.21]], k.or)
      k.E(0.23, -0.27, 0.055, 0, { fixe: true, fin: 0.7, lueur: k.feu2 })
      return
    }
    if (!k.pose) k.braises(0, 0.1, 1.05, 0.7, k.dos ? 2 : 4)
    soleil()
    if (k.face && !triste) huppe(0, 0)
    B(rond(M(VAGUE)), k.feu)
    if (grand) for (const j of [1, -1]) g.poly(rond(j > 0 ? vague : gauche(vague)), k.feu2)
    plumes(M, 0.1, 0, (triste ? 0.35 : joie ? -1.35 : -1.02) + bat, (triste ? 1.4 : joie ? 0.1 : 0.55) + bat)
    for (let j = -1; j < 2; j += 2) serre(j * 0.08, 0.41 - Math.max(0, j * w) * 0.08, j)
    B(k.lisse(M([[0.08, -0.2], [0.19, 0.0], [0.17, 0.2], [0.05, 0.31]]), 2), k.c)
    const tete = k.lisse(M([[0.06, -0.45], [0.17, -0.38], [0.2, -0.25], [0.12, -0.16], [0.04, -0.12]]), 2)
    if (k.dos) {
      // De dos, trois longues plumes ocellées d'or tombent des reins.
      const plume = (x, l) => k.lisse([[0, 0.02], [x * 0.5 + 0.08, l * 0.6], [x + 0.05, l - 0.06], [x, l + 0.03], [x - 0.07, l - 0.08], [x * 0.5 - 0.08, l * 0.6]], 2)
      for (const x of grand ? [-0.17, 0.17, 0] : [0]) {
        B(plume(x + q, x ? 0.36 : 0.41), x ? k.feu : k.c)
        if (grand) g.ellipse(x * 0.95 + q, x ? 0.26 : 0.3, 0.036, 0.05, k.or)
      }
      B(tete, k.c)
      huppe(0, 0)
      return
    }
    if (grand) {
      // Gorgerin d'or, d'une seule pointe.
      g.poly(M([[0.1, -0.13], [0.145, -0.05], [0.07, 0.02], [0.0, 0.09]]), k.or)
    }
    B(tete, k.c)
    g.poly(M([[0.02, -0.26], [0.18, -0.36], [0.165, -0.23], [0.06, -0.19]]), k.e)
    if (grand) { g.poly([[0, -0.42], [0.035, -0.36], [0, -0.28], [-0.035, -0.36]], k.or) }
    k.E(0, -0.275, 0.066, 0.09, { fin: 0.7, lueur: k.feu2 })
    if (joie) g.poly([[-0.045, -0.18], [0.045, -0.18], [0.025, -0.06], [-0.025, -0.06]], k.N)
    B([[-0.055, -0.24], [0.055, -0.24], [0.035, -0.17], [0, -0.11], [-0.035, -0.17]], k.or)
  }
})
  })()
  ;(function () {
// Tournicot : petit escargot curieux, grande coquille à une seule spirale claire, deux yeux au bout de leurs tentacules.
// Spirale de r à presque rien autour de (x, y), n points ; s : sens de l'enroulement.
const spirale = (x, y, r, tours, n, s) => {
  const l = []
  for (let i = 0; i <= n; i++) {
    const f = i / n, t = (0.5 + f * tours * 2) * Math.PI, q = r * (1 - f * 0.88)
    l.push([x + Math.cos(t) * q * s, y + Math.sin(t) * q])
  }
  return l
}
SKIN('tournicot', {
  haut: -0.475, ventre: 0.2, tilt: 0.05, ombre: 0.46,
  dessine(k) {
    const { g, w, sd, dos, P } = k, joie = k.pose === 'joie', triste = k.pose === 'triste', big = k.det > 1
    // Il avance en s'étirant : la tête file, la queue suit. Triste, il se tasse sous sa coquille.
    const va = w * 0.03, bas = triste ? 0.05 : 0, v = k.idle(0.6, 0) * 0.015, spi = k.mix(k.lt, k.W, 0.35)
    // La peau reste près de la couleur du joueur : avec k.lt seul, le pâle l'emportait sur la coquille.
    const peau = k.mix(k.lt, k.mix(k.c, k.c2, 0.5), 0.36)
    const coquille = (x, y, r, s) => {
      k.O(x, y, r, r * 0.97, k.c)
      k.L(spirale(x, y + 0.01, r * 0.72, 1.6, big ? 32 : 18, s), spi, 0.056, !k.det)
    }
    if (dos) {
      // De dos, la coquille cache tout ; les deux yeux dépassent, la queue vient vers nous.
      k.U(() => {
        for (const j of [-1, 1]) {
          const x = j * (triste ? 0.36 : 0.25), y = (triste ? -0.27 : joie ? -0.5 : -0.46) + v * j
          k.L([[j * 0.14, -0.1], [x, y]], peau, 0.07)
          k.O(x, y, 0.105, 0.12, peau)
          if (!k.soot) k.O(x, y - 0.012, 0.082, 0.092, k.W, true)
        }
      })
      k.B(k.lisse([[-0.46, 0.42], [-0.4, 0.2], [0.4, 0.2], [0.46, 0.42]], 3), peau)
      coquille(0, 0, 0.35, 1)
      k.O(va, 0.36, 0.15, 0.055, peau)
      return
    }
    // Tête et tentacules : de face elle se penche hors de la coquille, de profil elle la devance.
    const hx = (sd ? 0.27 : 0.2) + va, hy = 0.14 + bas, e = sd ? 0.105 : 0.145, r = 0.1
    const ey = (joie ? -0.45 : triste ? -0.13 : -0.36) + v, ex = hx + 0.03
    coquille(sd ? -0.15 : -0.13, -0.06 + bas * 0.6, 0.355, 1)
    k.U(() => {
      k.B(k.lisse([[-0.62 - va, 0.42], [-0.34, 0.33], [0, 0.23], [hx + 0.18, 0.2], [hx + 0.2, 0.42]], 3), peau)
      k.O(hx, hy, 0.2, 0.19, peau)
      for (const j of [-1, 1]) {
        k.L([[hx + j * 0.07, hy - 0.08], [ex + j * e, ey]], peau, 0.07)
        k.O(ex + j * e, ey, r + 0.02, r * 1.15 + 0.02, peau)
      }
    })
    k.E(ex, ey, r, e, true)
    if (big) for (const j of [-1, 1]) if (!sd || j > 0) g.ellipse(hx + j * (sd ? -0.05 : 0.125), hy + 0.05, 0.04, 0.028, k.mix(k.rouge, k.W, 0.5))
    k.bouche(hx - (sd ? 0.03 : 0), hy + (joie ? 0.03 : 0.05), joie ? 0.21 : 0.16, true)
  }
})
  })()
  // <<< DESSINS

  // Rang dessiné : un Skin sans dessin (retiré, ou inconnu d'une page ancienne) prend l'allure du gratuit, jamais une erreur.
  const rangDe = (v) => (v >= 0 && v < LIST.length && DESSINS[LIST[v | 0].id] ? v | 0 : 0)

  function draw(g, a, x, y, u, color, o) {
    const q = o || RIEN, f = rangDe(q.place), S = LIST[f], d = DESSINS[S.id]
    if (!d || !(u > 0)) return
    const dir = q.dir >= 0 && q.dir < 4 ? q.dir | 0 : 2, seed = q.seed || 0, m = a.motion >= 0 ? a.motion : 1, t = a.t || 0
    const T = teinte(color, q.colorB || '', q.soot ? 's' : q.ghost ? 'g' : 'n')
    for (const n in T) if (n !== 'tons') k[n] = T[n]
    k.g = g; k.u = u; k.m = m; k.seed = seed; k.ol = max(0.24 / u, 0.017)
    k.pose = q.pose === 'joie' || q.pose === 'triste' ? q.pose : ''
    // Trois niveaux : sous 14, un pictogramme ; de 14 à 30, le terrain ; au-delà, carrousel, compte et podium.
    // NOTE 2026-12 : les images de joie et de triste se peignent à 28 ; dès 24, une pose garde donc les finitions du grand.
    k.det = u < 14 ? 0 : u < (k.pose ? 24 : 30) ? 1 : 2
    k.dir = dir; k.sd = dir < 2; k.dos = dir === 3; k.face = dir === 2
    /*
     * NOTE 2026-12-24 (E53, coût à huit joueurs) : sur le terrain et en petit, la vie au repos avance par huit poses par
     * seconde, décalées par la graine, et le pas par huit poses par foulée. À chaque image, tous les points changeaient, et
     * aucun tracé ne se gardait (kernel.js, s.path, PROTOCOL §48.7). Le mouvement d'ensemble (penché, rebond, saut) reste
     * continu : il ne tient qu'à la matrice.
     */
    const pas = q.walk || 0, w = pas ? sin(pas) : 0, brut = k.det > 1
    k.t = brut ? t : (floor(t * 8 + seed * 0.37) - floor(seed * 0.37)) / 8
    k.pas = brut ? pas : (floor(pas * 4 / P) & 7) * P / 4
    k.marche = pas !== 0; k.w = brut || !pas ? w : sin(k.pas)
    k.soot = !!q.soot; k.ghost = !!q.ghost
    tons = T.tons ? T.tons[k.det] : null; y0 = S.haut; passe = 0
    clos = k.soot || (k.t + seed * 0.7) % 3.4 < 0.12
    const triste = k.pose === 'triste', saut = k.pose === 'joie' ? abs(sin(t * 5 + seed)) * 0.05 * m : 0
    // Revenant : pâle, il flotte sur trois bouffées, sans ombre au sol.
    const up = u * (q.ghost ? 0.12 + 0.03 * m * sin(t * 3) : saut)
    if (q.ghost) for (let j = -1; j < 2; j++) g.circle(x + j * u * 0.22, y + u * 0.36 + sin(t * 6 + j) * u * 0.03 * m, u * 0.14, k.c)
    else g.ellipse(x, y + u * 0.42, u * (d.ombre || 0.4), u * 0.1, OMBRE)
    g.push()
    g.translate(x, y - up + u * (FIN - abs(w) * 0.06))
    g.scale(dir === 1 ? -u : u, u)
    // Triste : tout le Skin penche et se tasse depuis ses pieds, la tête basse.
    g.rotate(w * S.tilt - (triste ? 0.13 : 0))
    if (triste) g.scale(1.05, 0.92)
    g.translate(0, -FIN)
    d.dessine(k)
    g.pop()
    const hy = y - up + u * S.haut
    if (triste && k.det) nuage(g, x + u * 0.42, y - u * 0.56, u * 0.1)
    if (k.pose === 'joie' && k.det) for (let j = -1; j < 2; j += 2) k.etoile(x + j * u * 0.52, y - u * 0.62, u * 0.07, 0.4 * j + k.idle(0.5, j) * 0.4, OR)
    // IA : badge de fer à voyant, au pied gauche, à une place fixe : loin des yeux, de la couronne et du numéro de place.
    // NOTE 2026-12 : à l'épaule, il couvrait l'œil gauche de plusieurs Skins (planche du jury).
    if (q.robot) {
      const bx = x - u * 0.44, by = y - up + u * 0.28, r = u * 0.14, on = !(m > 0) || floor(t * 2 + seed) % 2 === 0
      g.rect(bx - r - 0.4, by - r - 0.4, 2 * r + 0.8, 2 * r + 0.8, BORD_FER, r * 0.6)
      g.rect(bx - r, by - r, 2 * r, 2 * r, FER, r * 0.5)
      g.circle(bx, by, r * 0.45, on ? N : OR)
    }
    if (q.crown) couronne(g, x, hy, u, q.crown === 'rim')
  }
  const BORD_FER = mix(FER, N, 0.6)
  // Contour seul (rim) : la tête du classement sans faire une cible. Pleine : 3 s au départ et aux annonces.
  function couronne(g, x, y, u, rim) {
    const w = u * 0.2, h = u * 0.2
    const pts = [[x - w, y], [x - w * 1.1, y - h * 0.95], [x - w * 0.45, y - h * 0.5], [x, y - h * 1.1], [x + w * 0.45, y - h * 0.5], [x + w * 1.1, y - h * 0.95], [x + w, y]]
    if (rim) { g.path(pts, OR, max(0.5, u * 0.05), true); return }
    g.poly(pts, OR)
    g.circle(x, y - h * 0.28, u * 0.04, ALERTE)
  }
  // Petit nuage gris au-dessus d'un Skin triste : se lit de loin, même en miniature au téléphone.
  const BORD_NUAGE = mix('#8a8fa8', N, 0.6)
  function nuage(g, x, y, r) {
    for (let p = 0; p < 2; p++) for (let j = -1; j < 2; j++) g.circle(x + j * r, y + abs(j) * r * 0.4, r * (j ? 0.75 : 1) + (p ? 0 : r * 0.2), p ? '#8a8fa8' : BORD_NUAGE)
  }

  LIST.forEach(Object.freeze)
  root.ArcadianSkins = Object.freeze({
    LIST: Object.freeze(LIST), TIERS: Object.freeze(TIERS), COLORS: Object.freeze(COLORS), SAFE: Object.freeze(SAFE),
    SAFE_NAMES: Object.freeze(SAFE_NAMES), SCENE, STRIDE, PAIRS, pair, colorOf, shapeOf, valid, find, indexOf, free, draw,
    // Un Skin dont le dessin manque encore (make-skins.js --check le refuse).
    drawn: (id) => !!DESSINS[id]
  })
  if (typeof module === 'object' && module && module.exports) module.exports = root.ArcadianSkins
})(typeof globalThis !== 'undefined' ? globalThis : this)
