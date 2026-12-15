// Rôle : jeu officiel « Gros Bobards » : une question vraie et insolite, chacun écrit un faux crédible sur son
//   téléphone, toutes les réponses se posent mélangées sur le grand écran, puis chacun vote pour celle qu'il croit vraie.
// Contrat : sdk/SPEC.md, règles A à N, R et T ; temps réel, §13 écran privé (son vote, son bobard, le joker), §17 a.ask.
// Invariants : tout ce qui change vit dans `s` ; draw et phone ne modifient jamais `s` ; un bobard ne passe que par
//   g.text, entier, sans être comparé ni découpé (R3) ; l'auteur reste caché jusqu'à la révélation (R9).
// Testé par : node sdk/validator/cli.js sdk/games/gros-bobards.js, puis node scripts/make-shots.js gros-bobards.

// NOTE 2026-11 : R3 interdit de lire les lettres d'une réponse, donc le jeu ne voit ni deux bobards identiques ni
// celui qui écrit la vraie réponse ; les questions sont choisies pour que la réponse exacte se devine mal.
// NOTE 2026-11 : R8 relu pour le rythme, point faible du genre : les cartes se posent une à une (une par seconde,
// la dernière posée encadrée pour guider l'œil), restent affichées, et le vote n'ouvre que 3 s après la dernière ;
// chacune se lit donc 3 s au moins, sans les 27 s d'un défilé carte par carte à 9 cartes.

// Durées en secondes. Pire cas à 8 joueurs, 3 questions, 40 s d'écriture et dix cartes :
// 3 × (3,2 + 40 + 12 + 15 + 20,6 + 4) = 284,4 s, sous les 300 s de la manche. L'intro dure plus de 3 s pour
// que l'annonce de la règle du moment, au début de l'écriture, respecte l'écart de G8.
const INTRO_SECONDS = 3.2
const PARADE_STEP = 1
const PARADE_HOLD = 3
const VOTE_SECONDS = 15
const VOTE_WARN = 5
const REVEAL_STEP = 2.2
const REVEAL_TRUTH = 3
const SCORES_SECONDS = 4
const WRITE_WARN = 10

// Points : +1 au bobard envoyé (E4), 10 pour la vérité, 5 par ami piégé, tout compte double en finale (D6, E6).
const WRITE_POINTS = 1
const TRUTH_POINTS = 10
const FOOL_POINTS = 5
const GOLD_BONUS = 10
const FINAL_MULT = 2

// Cartes : six au moins (à 3 joueurs, quatre cartes rendraient la vérité trop facile), dix au plus (2 × 5 à l'écran).
const MIN_CARDS = 6
const MAX_CARDS = 10
const HOUSE_LIES = 6
const TRAP_EXTRA = 2
const TRAP_MAX_PLAYERS = 4

// Règles du moment, tirées par init pour la question qui précède la finale (T10).
const TWIST_TRAP = 0
const TWIST_GOLD = 1
const TWIST_HUNT = 2
const TWIST_NAMES = ['MAISON PIEGEE', "BOBARD D'OR", 'CHASSE AU VRAI']

// G8 : 3 s entre deux annonces, plus une marge de quelques pas.
const ANNOUNCE_GAP = 186

// Robots : ils votent après ce délai, décalé d'un robot à l'autre, pour qu'on les voie hésiter.
const BOT_VOTE_DELAY = 2
const BOT_VOTE_STAGGER = 0.6
const SALT_MAX = 997

// H2 : six sons par seconde au plus, quand huit joueurs envoient ou votent au même pas.
const SFX_WINDOW = 60
const SFX_MAX = 6
const POKE_SECONDS = 0.3

// Mise en page de l'écran commun : question sur deux lignes, cartes en deux colonnes de cinq, bande des pseudos.
const CARD_W = 158
const CARD_H = 22
const CARD_DY = 24
const CARD_Y0 = 37
const CARD_ROWS = 5
const STRIP_Y = 162
const STRIP_ROW = 10
const STRIP_COLS = 4
const BAR_W = 280

const ASK_TEXT = 'TON BOBARD ?'
const ASK_MAX = 26

// Banque des questions, écrite pour le jeu : [thème, ligne 1, ligne 2, vérité, six bobards de la maison].
// Faits vrais et vérifiables ; 26 caractères au plus partout, caractères de G1 seulement. Thèmes : 0 animaux,
// 1 corps, 2 histoire, 3 espace, 4 mots, 5 inventions ; huit questions par thème, trois thèmes différents par manche.
const THEMES = 6
const BANK = [
  [0, 'LE WOMBAT FAIT DES CROTTES', 'EN FORME DE ...', 'CUBES', 'ETOILES', 'COEURS', 'SPIRALES', 'PYRAMIDES', 'TRIANGLES', 'BILLES PLATES'],
  [0, 'COMBIEN DE COEURS A', 'UNE PIEUVRE ?', 'TROIS', 'DEUX', 'HUIT', 'QUATRE', 'CINQ', 'SIX', 'AUCUN'],
  [0, 'LES FLAMANTS SONT ROSES', 'A CAUSE DE ...', "CE QU'ILS MANGENT", 'LEUR SANG CHAUD', 'LA LUMIERE DU SOIR', 'LEUR SALIVE', 'LEUR TIMIDITE', "L'EAU SALEE", 'LEUR SOMMEIL'],
  [0, 'LES LOUTRES DE MER DORMENT', 'EN SE TENANT PAR ...', 'LA PATTE', 'LA QUEUE', 'LES MOUSTACHES', 'LES OREILLES', 'LE COU', 'LES DENTS', 'LE MUSEAU'],
  [0, "LE COEUR D'UNE CREVETTE", 'SE TROUVE DANS SA ...', 'TETE', 'QUEUE', 'PATTE', 'CARAPACE', 'BOUCHE', 'ANTENNE', 'NAGEOIRE'],
  [0, 'LES PAPILLONS GOUTENT', 'CE QU\'ILS MANGENT AVEC ...', 'LEURS PATTES', 'LEURS AILES', 'LEURS ANTENNES', 'LEURS YEUX', 'LEURS ECAILLES', 'LEURS POILS', 'LEUR VENTRE'],
  [0, 'LA LANGUE DE LA GIRAFE', 'EST DE COULEUR ...', 'BLEU NOIR', 'ROSE VIF', 'JAUNE', 'VERTE', 'ORANGE', 'BLANCHE', 'ROUGE SANG'],
  [0, 'UN KOALA DORT JUSQU\'A', '... HEURES PAR JOUR', '22', '9', '12', '6', '14', '3', '11'],
  [1, 'UN BEBE NAIT AVEC', 'ENVIRON ... OS', '300', '100', '150', '180', '500', '60', '1000'],
  [1, 'LES ONGLES DES MAINS', 'POUSSENT PLUS VITE QUE ...', 'CEUX DES PIEDS', 'LES CHEVEUX', 'LA BARBE', 'LE GAZON', 'LES SOURCILS', 'LES CHAMPIGNONS', 'LE BAMBOU'],
  [1, 'IMPOSSIBLE DE ... EN SE', 'BOUCHANT LE NEZ', 'FREDONNER', 'SIFFLER', 'TOUSSER', 'AVALER', 'CHANTER', 'BAILLER', 'CLIGNER DES YEUX'],
  [1, 'LE SEUL OS DU CORPS QUI NE', 'TOUCHE AUCUN AUTRE OS', "L'OS HYOIDE", 'LE COCCYX', 'LA ROTULE', "L'ETRIER", 'LA CLAVICULE', "L'OMOPLATE", 'LE STERNUM'],
  [1, 'ON A AUTANT DE POILS', 'SUR LE CORPS QUE ...', 'UN CHIMPANZE', 'UN OURS', 'UN CHAT', 'UN LAPIN', 'UNE TAUPE', 'UN MOUTON', 'UN HAMSTER'],
  [1, 'A LA NAISSANCE, UN BEBE', "N'A PAS ENCORE DE ...", 'ROTULES EN OS', 'ONGLES', 'CILS', 'EMPREINTES', 'PAPILLES', 'SOURCILS', 'CLAVICULES'],
  [1, 'LE SEUL ORGANE INTERNE QUI', 'PEUT REPOUSSER TOUT SEUL', 'LE FOIE', 'LE COEUR', 'LE REIN', 'LA RATE', 'LE PANCREAS', "L'ESTOMAC", 'LE POUMON'],
  [1, 'NOS CHEVEUX CONTIENNENT', 'UN TOUT PETIT PEU DE ...', 'OR', 'SUCRE', 'SABLE', 'CRAIE', 'CHOCOLAT', 'VERRE', 'LAIT'],
  [2, "EN 1932, L'AUSTRALIE A", 'PERDU UNE GUERRE CONTRE', 'DES EMEUS', 'DES KANGOUROUS', 'DES LAPINS', 'DES CRABES', 'DES KOALAS', 'DES CHAMEAUX', 'DES CRAPAUDS'],
  [2, "L'ANIMAL NATIONAL DE", "L'ECOSSE EST ...", 'LA LICORNE', 'LE CERF', "L'AIGLE", 'LE CORBEAU', 'LE LOUP', 'LE HERISSON', 'LE SAUMON'],
  [2, 'EN 1807, NAPOLEON A ETE', 'ATTAQUE PAR DES ...', 'LAPINS', 'CANARDS', 'CHEVRES', 'CORBEAUX', 'SANGLIERS', 'CHATS', 'OIES'],
  [2, 'LA TOUR EIFFEL DEVAIT', 'ETRE DEMONTEE APRES ...', '20 ANS', '1 AN', '5 ANS', '10 ANS', '50 ANS', '3 MOIS', '100 ANS'],
  [2, 'CLEOPATRE EST PLUS PROCHE', 'DE NOUS QUE DE ...', 'LA GRANDE PYRAMIDE', 'JULES CESAR', 'ALEXANDRE LE GRAND', 'TOUTANKHAMON', 'LA GUERRE DE TROIE', 'HOMERE', 'LA FONDATION DE ROME'],
  [2, 'LES PREMIERES BROSSES A', 'DENTS ETAIENT EN POILS DE', 'COCHON', 'CHAT', 'LAPIN', 'CHEVRE', 'OURS', 'CHAMEAU', 'HERISSON'],
  [2, 'AU MOYEN AGE, ON A FAIT', 'DES PROCES A DES ...', 'COCHONS', 'TOMATES', 'FANTOMES', 'NUAGES', 'CHAISES', 'EPOUVANTAILS', 'ARCS-EN-CIEL'],
  [2, "L'UNIVERSITE D'OXFORD", "EST PLUS VIEILLE QUE ...", "L'EMPIRE AZTEQUE", "L'EMPIRE ROMAIN", "L'EGYPTE ANTIQUE", 'LA GRECE ANTIQUE', "L'EMPIRE PERSE", 'LE COLISEE', 'LES PYRAMIDES'],
  [3, 'SUR VENUS, UN JOUR DURE', 'PLUS LONGTEMPS QUE ...', 'UNE ANNEE DE VENUS', 'UN SIECLE', 'UNE VIE HUMAINE', 'MILLE ANS', 'UNE ANNEE DE MARS', 'UNE ANNEE DE JUPITER', 'DIX ANS'],
  [3, 'SELON LES ASTRONAUTES,', "L'ESPACE SENT ...", 'LE STEAK GRILLE', 'LA VANILLE', 'LA ROSE', 'LE CITRON', 'LA MENTHE', 'LE POISSON', 'LE CHOCOLAT'],
  [3, 'SUR NEPTUNE ET URANUS,', 'IL PLEUT PEUT-ETRE DES ...', 'DIAMANTS', 'RUBIS', 'PERLES', 'CAILLOUX', 'BILLES DE VERRE', "PIECES D'OR", 'EMERAUDES'],
  [3, 'LES TRACES DE PAS SUR LA', 'LUNE VONT RESTER ...', "DES MILLIONS D'ANNEES", '10 ANS', 'UN SIECLE', '3 JOURS', '6 MOIS', '50 ANS', 'UNE NUIT'],
  [3, "UNE CUILLERE D'ETOILE A", 'NEUTRONS PESE ...', 'DES MILLIARDS DE TONNES', '1 KILO', '100 GRAMMES', 'UNE TONNE', 'RIEN DU TOUT', "AUTANT QU'UN CHAT", '10 KILOS'],
  [3, 'LE SOLEIL PESE ... DE', 'TOUT LE SYSTEME SOLAIRE', '99 %', '25 %', '50 %', '10 %', '75 %', '33 %', '60 %'],
  [3, 'SUR MARS, LES COUCHERS', 'DE SOLEIL SONT ...', 'BLEUS', 'VERTS', 'VIOLETS', 'ROSES', 'NOIRS', 'BLANCS', 'DORES'],
  [3, 'LES ARBRES SUR TERRE SONT', 'PLUS NOMBREUX QUE LES ...', 'ETOILES DE LA GALAXIE', 'GRAINS DE SABLE', 'FOURMIS', 'INSECTES', "BRINS D'HERBE", 'GOUTTES DE PLUIE', "CELLULES D'UN CORPS"],
  [4, 'LEGO VIENT DU DANOIS', 'LEG GODT, QUI VEUT DIRE', 'JOUE BIEN', 'PETITE BRIQUE', 'BLOC MAGIQUE', 'CONSTRUIS', 'BOIS SOLIDE', "JOUET D'ENFANT", 'PIECE A PIECE'],
  [4, 'ROBOT VIENT DU TCHEQUE', 'ET VEUT DIRE ...', 'CORVEE', 'MACHINE', 'HOMME DE FER', 'OBEISSANT', 'CERVEAU', 'PETIT FRERE', 'SOLDAT'],
  [4, "ALGEBRE VIENT DE L'ARABE", 'ET VEUT DIRE ...', 'REMISE EN PLACE', 'NOMBRE', 'CALCUL', 'MAGIE DES CHIFFRES', 'SAGESSE', 'MESURE', 'ENIGME'],
  [4, 'BANQUEROUTE VOULAIT DIRE', "A L'ORIGINE ...", 'BANC CASSE', 'CAISSE VIDE', 'ROUTE DES BANQUES', 'POCHE TROUEE', 'BOURSE PERDUE', 'COMPTE FERME', 'PIECE FAUSSE'],
  [4, "SALAIRE VIENT D'UN MOT", 'LATIN QUI VEUT DIRE ...', 'SEL', 'OR', 'TRAVAIL', 'SUEUR', 'PAIN', 'RECOMPENSE', 'PIECE'],
  [4, "MOUSTIQUE VIENT D'UN MOT", 'ESPAGNOL QUI VEUT DIRE', 'PETITE MOUCHE', 'PIQUEUR', 'BUVEUR DE SANG', 'BRUIT AIGU', 'VAMPIRE', "NUIT D'ETE", 'AIGUILLE'],
  [4, 'KETCHUP VIENT DE CHINE', 'ET DESIGNAIT ...', 'UNE SAUCE DE POISSON', 'UNE TOMATE', 'UN DRAGON ROUGE', 'UN BOL DE RIZ', 'UNE EPICE', 'UNE SOUPE', 'DU JUS DE PRUNE'],
  [4, 'EN ISLANDE, UN PRENOM DE', 'BEBE DOIT ETRE ...', 'APPROUVE PAR UN COMITE', 'DE 3 LETTRES', "CELUI D'UN VOLCAN", 'TIRE AU SORT', 'UN NOM DE FLEUR', 'DONNE PAR LE MAIRE', 'CELUI DU GRAND-PERE'],
  [5, 'LE FOUR A MICRO-ONDES EST', 'NE GRACE A ...', 'UN CHOCOLAT FONDU', 'UN GLACON FONDU', 'UNE TARTINE GRILLEE', 'UN CAFE FROID', 'UN CHAT FRILEUX', 'UN PARI PERDU', 'UNE SOUPE BRULEE'],
  [5, 'LE PAPIER BULLE DEVAIT', "D'ABORD SERVIR DE ...", 'PAPIER PEINT', 'ISOLANT DE FUSEE', 'JOUET ANTISTRESS', 'MATELAS', 'BOITE A OEUFS', 'SEMELLE', 'BALLON'],
  [5, 'LA PREMIERE WEBCAM', 'SURVEILLAIT ...', 'UNE CAFETIERE', 'UN AQUARIUM', 'UN BEBE', 'UNE PORTE', 'UN PARKING', 'UN POULAILLER', 'UN FRIGO'],
  [5, "LE POST-IT EST NE D'UNE", 'COLLE QUI ETAIT ...', 'TROP FAIBLE', 'TROP FORTE', 'TOXIQUE', 'PARFUMEE', 'GLACEE', 'VOLEE', 'MAGNETIQUE'],
  [5, 'LE DISQUE VOLANT EST NE', 'DES MOULES A ...', 'TARTE', 'GLACONS', 'PIZZA', 'GAUFRE', 'CREPE', 'PAIN', 'MADELEINE'],
  [5, 'LE STETHOSCOPE EST NE', 'POUR NE PAS AVOIR A ...', 'COLLER SON OREILLE', 'CRIER', 'TOUSSER', 'SE SALIR LES MAINS', 'ATTRAPER FROID', 'DEMANDER LE NOM', 'SE PENCHER'],
  [5, 'LA PREMIERE SOURIS', "D'ORDINATEUR ETAIT EN ...", 'BOIS', 'VERRE', 'FER', 'CAOUTCHOUC', 'CUIR', 'PORCELAINE', 'LIEGE'],
  [5, 'LA PATE A MODELER SERVAIT', "D'ABORD A NETTOYER ...", 'LE PAPIER PEINT', 'LES VITRES', 'LES CHAUSSURES', 'LES OREILLES', 'LES CASSEROLES', 'LES TABLEAUX', 'LES DENTS'],
]

// Kamélo, le caméléon du Bureau des Fausses Nouvelles : il change de teinte à chaque bobard démasqué.
// '#' prend la couleur passée au dessin (SPEC §6).
const KAMELO = [
  '........#####...',
  '......########..',
  '....#######wwk#.',
  '..##########ww##',
  '.###############',
  '###############.',
  '#.############..',
  '#..##.....##....',
  '##.##.....##....',
  '.##.............',
]
// NOTE 2026-11 : B5, une mascotte de décor ne prend jamais une couleur de joueur (vert, rose, cyan, jaune, orange,
// violet et rouge le sont tous à huit) : Kamélo alterne entre le bleu et l'encre, seules teintes libres.
const KAMELO_TINTS = ['blue', 'white']

function fill(n, v) {
  const r = []
  for (let i = 0; i < n; i++) r.push(v)
  return r
}

function range(n) {
  const r = []
  for (let i = 0; i < n; i++) r.push(i)
  return r
}

// H2 : un plafond de sons par seconde ; H6 : la note ne dépasse jamais 12 demi-tons.
function sound(s, a, name, step) {
  if (a.frame - s.sfxFrame >= SFX_WINDOW) {
    s.sfxFrame = a.frame
    s.sfxCount = 0
  }
  if (s.sfxCount >= SFX_MAX) return
  s.sfxCount++
  if (step === undefined) a.sfx(name)
  else a.sfx(name, Math.min(12, Math.max(0, Math.round(step))))
}

// G8 : une annonce trop proche de la précédente est sautée, l'écran garde de toute façon le texte de la phase.
function announce(s, a, text, color) {
  if (a.frame - s.lastAnnounce < ANNOUNCE_GAP) return false
  s.lastAnnounce = a.frame
  a.announce(text, color)
  return true
}

function question(s) {
  return BANK[s.qs[s.round - 1]]
}

function isFinal(s) {
  return s.round === s.qCount
}

// La règle du moment vaut pour la question qui précède la finale, -1 ailleurs.
function twistNow(s) {
  return s.round === s.qCount - 1 ? s.twist : -1
}

function mult(s) {
  return isFinal(s) ? FINAL_MULT : 1
}

function everyone(s, a, list) {
  for (const p of a.players) if (a.connected(p) && !list[p.id]) return false
  return true
}

// On ne vote ni pour son propre bobard ni pour celui que le joker a barré.
function allowed(s, i, k) {
  const c = s.cards[k]
  return c !== undefined && c.owner !== i && !(s.joker === i && s.jokerCard === k)
}

// Carte suivante dans le sens dir, en sautant celles qu'on ne peut pas choisir ; la vérité l'est toujours.
function nextCard(s, i, from, dir) {
  const n = s.cards.length
  let at = from
  for (let k = 0; k < n; k++) {
    at = (at + dir + n) % n
    if (allowed(s, i, at)) return at
  }
  return Math.max(0, s.truthCard)
}

// Case d'une carte : deux colonnes, le bloc centré en hauteur, une carte seule sur sa rangée centrée.
function cardBox(s, k) {
  const n = s.cards.length
  const rows = Math.ceil(n / 2)
  const y0 = CARD_Y0 + Math.floor(((CARD_ROWS - rows) * CARD_DY) / 2)
  const alone = n % 2 === 1 && k === n - 1
  return { x: alone ? 81 : 1 + (k % 2) * 160, y: y0 + Math.floor(k / 2) * CARD_DY }
}

// Place d'un pseudo dans la bande du bas : rangées de quatre, chacune centrée.
function stripPos(a, id) {
  const n = a.players.length
  const rows = Math.ceil(n / STRIP_COLS)
  const row = Math.floor(id / STRIP_COLS)
  const inRow = Math.min(STRIP_COLS, n - row * STRIP_COLS)
  const x = (320 / inRow) * ((id % STRIP_COLS) + 0.5)
  return { x: Math.round(x), y: rows > 1 ? STRIP_Y + row * STRIP_ROW : STRIP_Y + STRIP_ROW / 2 }
}

// Une question : tout ce qui ne vaut que pour elle repart de zéro.
function newQuestion(s, a) {
  const n = a.players.length
  s.phase = 'intro'
  s.phaseAt = a.t
  s.said = false
  s.houseBase = a.randInt(0, HOUSE_LIES - 1)
  s.lies = fill(n, '')
  s.wrote = fill(n, false)
  s.cards = []
  s.votes = []
  s.truthCard = -1
  s.shown = 0
  s.vote = fill(n, -1)
  s.gained = fill(n, 0)
  s.revealList = []
  s.revealAt = -1
  s.tick = -1
  s.jokerCard = -1
  s.joker = -1
  // E6 : avant la finale, le dernier au score (au tirage en cas d'égalité) reçoit le joker, un bobard barré.
  if (isFinal(s) && s.qCount > 1) {
    let low = Infinity
    for (const p of a.players) low = Math.min(low, a.score(p))
    s.joker = a.pick(a.players.filter((p) => a.score(p) === low)).id
    s.before = s.joker
  }
}

function stepIntro(s, a) {
  if (!s.said) {
    s.said = true
    if (isFinal(s) && s.qCount > 1) announce(s, a, 'FINALE X2', 'orange')
    else announce(s, a, 'QUESTION ' + s.round, 'yellow')
    sound(s, a, 'power')
  }
  if (a.t - s.phaseAt < INTRO_SECONDS) return
  s.phase = 'write'
  s.phaseAt = a.t
  if (twistNow(s) >= 0) announce(s, a, TWIST_NAMES[s.twist], 'pink')
}

// Écriture : chacun écrit son bobard en même temps ; la bande du bas dit qui écrit encore (R6).
function stepWrite(s, a) {
  for (const p of a.players) {
    const i = p.id
    if (s.wrote[i]) continue
    a.ask(p, { text: ASK_TEXT, max: ASK_MAX })
    const txt = a.answer(p)
    if (txt === null) continue
    s.lies[i] = txt
    s.wrote[i] = true
    a.addScore(p, WRITE_POINTS)
    s.gained[i] += WRITE_POINTS
    const at = stripPos(a, i)
    a.popup(at.x, at.y - 8, '+' + WRITE_POINTS, 'yellow')
    sound(s, a, 'blip')
    a.rumble(p, 60)
  }
  const left = s.writeSeconds - (a.t - s.phaseAt)
  // D7 : les dix dernières secondes tiquent.
  const sec = Math.ceil(left)
  if (left <= WRITE_WARN && sec !== s.tick && sec > 0) {
    s.tick = sec
    sound(s, a, 'bounce')
  }
  if (!everyone(s, a, s.wrote) && left > 0) return
  // R4 : les champs se ferment ; la maison complète la liste, sans auteur ni points.
  for (const p of a.players) a.ask(p, null)
  buildCards(s, a)
  s.phase = 'parade'
  s.phaseAt = a.t
  s.shown = 0
  s.tick = -1
}

// Cartes de la question : les bobards écrits, la vérité, puis la maison jusqu'à six cartes (et deux de plus
// avec MAISON PIEGEE). Le bobard qu'un robot écrit est celui de la maison réservé à son siège : un siège de 0 à 5
// qui a écrit garde le sien hors de la liste, pour qu'un même texte ne se pose jamais deux fois.
function buildCards(s, a) {
  const q = question(s)
  const cards = []
  const used = fill(HOUSE_LIES, false)
  for (const p of a.players) {
    if (s.wrote[p.id]) {
      cards.push({ text: s.lies[p.id], kind: 'lie', owner: p.id })
      if (p.id < HOUSE_LIES) used[(s.houseBase + p.id) % HOUSE_LIES] = true
    } else s.silent[p.id]++
  }
  cards.push({ text: q[3], kind: 'truth', owner: -1 })
  let need = Math.max(0, MIN_CARDS - cards.length) + (twistNow(s) === TWIST_TRAP ? TRAP_EXTRA : 0)
  need = Math.min(need, MAX_CARDS - cards.length)
  for (const h of a.shuffle(range(HOUSE_LIES))) {
    if (need > 0 && !used[h]) {
      cards.push({ text: q[4 + h], kind: 'house', owner: -1 })
      need--
    }
  }
  s.cards = a.shuffle(cards)
  s.votes = fill(s.cards.length, 0)
  s.truthCard = s.cards.findIndex((c) => c.kind === 'truth')
  if (s.joker < 0) return
  // Le joker barre un bobard de la maison, sinon celui d'un autre joueur ; jamais la vérité ni le sien.
  let pool = range(s.cards.length).filter((k) => s.cards[k].kind === 'house')
  if (pool.length === 0) pool = range(s.cards.length).filter((k) => s.cards[k].kind === 'lie' && s.cards[k].owner !== s.joker)
  if (pool.length === 0) return
  s.jokerCard = a.pick(pool)
  a.tell(s.joker, 'UN BOBARD EN MOINS')
}

// Défilé : les cartes se posent une à une et restent ; le vote ouvre 3 s après la dernière (R8 relu).
function stepParade(s, a) {
  const n = s.cards.length
  const at = Math.min(n, Math.floor((a.t - s.phaseAt) / PARADE_STEP) + 1)
  if (at > s.shown) {
    s.shown = at
    sound(s, a, 'jump')
  }
  if (a.t - s.phaseAt < (n - 1) * PARADE_STEP + PARADE_HOLD) return
  s.phase = 'vote'
  s.phaseAt = a.t
  s.tick = -1
  for (const p of a.players) {
    const i = p.id
    s.cursor[i] = nextCard(s, i, -1, 1)
    s.lastX[i] = a.input(p).x
    s.salt[i] = a.randInt(0, SALT_MAX)
    a.tell(p, 'FLECHES, A = VOTER')
  }
}

// Vote : gauche et droite parcourent les cartes sur le téléphone, A vote ; un vote donné ne se reprend pas.
function stepVote(s, a) {
  for (const p of a.players) {
    const i = p.id
    const x = a.input(p).x
    const moved = x !== 0 && s.lastX[i] === 0
    s.lastX[i] = x
    const hit = a.pressed(p, 'a')
    if (moved || hit) s.poke[i] = a.t
    if (s.vote[i] >= 0) continue
    if (moved) s.cursor[i] = nextCard(s, i, s.cursor[i], x > 0 ? 1 : -1)
    if (hit && allowed(s, i, s.cursor[i])) {
      s.vote[i] = s.cursor[i]
      sound(s, a, 'blip')
      a.rumble(p, 80)
    }
  }
  const left = VOTE_SECONDS - (a.t - s.phaseAt)
  const sec = Math.ceil(left)
  if (left <= VOTE_WARN && sec !== s.tick && sec > 0) {
    s.tick = sec
    sound(s, a, 'bounce')
  }
  if (everyone(s, a, s.vote.map((v) => v >= 0)) || left <= 0) startReveal(s, a)
}

// Révélation : les bobards choisis par quelqu'un, dans l'ordre des cartes, puis la vérité en dernier.
function startReveal(s, a) {
  for (const v of s.vote) if (v >= 0) s.votes[v]++
  s.revealList = range(s.cards.length).filter((k) => k !== s.truthCard && s.votes[k] > 0)
  s.revealList.push(s.truthCard)
  s.revealAt = -1
  s.phase = 'reveal'
  s.phaseAt = a.t
}

function gain(s, a, id, pts, x, y, color) {
  if (pts <= 0) return
  a.addScore(id, pts)
  s.gained[id] += pts
  a.popup(x, y, '+' + pts, color)
}

function revealCard(s, a, k) {
  const c = s.cards[k]
  const m = mult(s)
  const box = cardBox(s, k)
  const cx = box.x + CARD_W / 2
  const voters = a.players.filter((p) => s.vote[p.id] === k)
  s.tint++
  if (c.kind === 'truth') {
    const pts = TRUTH_POINTS * m * (twistNow(s) === TWIST_HUNT ? 2 : 1)
    for (const p of voters) {
      s.found[p.id]++
      const at = stripPos(a, p.id)
      gain(s, a, p.id, pts, at.x, at.y - 8, 'green')
    }
    a.burst(cx, box.y + CARD_H / 2, 'green', 24)
    sound(s, a, 'power')
    if (twistNow(s) === TWIST_GOLD) goldBonus(s, a)
    if (voters.length === 0) announce(s, a, 'PERSONNE !', 'pink')
    return
  }
  for (const p of voters) {
    s.gulled[p.id]++
    if (c.kind === 'house') s.houseGulled[p.id]++
  }
  a.shake(2, 0.2)
  if (c.kind === 'house') {
    sound(s, a, 'hit')
    return
  }
  const o = c.owner
  s.fooled[o] += voters.length
  s.bestLie[o] = Math.max(s.bestLie[o], voters.length)
  s.foolRounds[o]++
  gain(s, a, o, FOOL_POINTS * voters.length * m, cx, box.y + 4, 'yellow')
  a.burst(cx, box.y + CARD_H / 2, a.players[o].color, 12 + voters.length * 3)
  // T7 : la note monte avec le nombre d'amis piégés.
  sound(s, a, 'coin', voters.length * 2)
  if (a.players.length >= 3 && voters.length === a.players.length - 1) announce(s, a, 'CARTON PLEIN', 'yellow')
}

// BOBARD D'OR : le ou les bobards qui ont piégé le plus d'amis gagnent un bonus.
function goldBonus(s, a) {
  let most = 0
  for (let k = 0; k < s.cards.length; k++) if (s.cards[k].kind === 'lie') most = Math.max(most, s.votes[k])
  if (most === 0) return
  for (let k = 0; k < s.cards.length; k++) {
    if (s.cards[k].kind !== 'lie' || s.votes[k] !== most) continue
    const box = cardBox(s, k)
    gain(s, a, s.cards[k].owner, GOLD_BONUS, box.x + CARD_W / 2, box.y + 12, 'yellow')
  }
}

// Un coup de tampon toutes les 2,2 s, la vérité tient 3 s ; puis le tableau de la question.
function stepReveal(s, a) {
  const list = s.revealList
  const elapsed = a.t - s.phaseAt
  const idx = Math.min(list.length - 1, Math.floor(elapsed / REVEAL_STEP))
  if (idx > s.revealAt) {
    s.revealAt = idx
    revealCard(s, a, list[idx])
  }
  if (elapsed < (list.length - 1) * REVEAL_STEP + REVEAL_TRUTH) return
  s.done++
  giveAwards(s, a)
  s.phase = 'scores'
  s.phaseAt = a.t
}

function stepScores(s, a) {
  if (a.t - s.phaseAt < SCORES_SECONDS) return
  if (s.round >= s.qCount) {
    s.phase = 'over'
    a.end()
    return
  }
  s.round++
  newQuestion(s, a)
}

// Joueur encore sans titre qui a le plus de list (au moins min), le premier en cas d'égalité ; -1 sinon.
function best(a, list, min, title) {
  let id = -1
  for (const p of a.players) {
    const v = list[p.id]
    if (title[p.id] === '' && v >= min && (id < 0 || v > list[id])) id = p.id
  }
  return id
}

// E15 et T9 : un titre par joueur, mérité pendant la manche, unique tant qu'il en reste. Recalculé après
// chaque question (le dernier appel compte) : si le chrono coupe la manche, chacun garde déjà le sien.
function giveAwards(s, a) {
  const title = fill(a.players.length, '')
  const give = (id, text) => {
    if (id >= 0 && title[id] === '') title[id] = text
  }
  const every = (list) => a.players.map((p) => (list[p.id] >= s.done ? 1 : 0))
  give(best(a, s.fooled, 2, title), 'ROI DU BOBARD')
  if (s.done === s.qCount && s.before >= 0) {
    let most = 0
    for (const p of a.players) most = Math.max(most, s.gained[p.id])
    if (most > 0 && s.gained[s.before] === most) give(s.before, 'REMONTADA')
  }
  give(best(a, s.bestLie, 2, title), "BOBARD D'OR")
  if (s.done >= 2) give(best(a, every(s.found), 1, title), 'DETECTEUR HUMAIN')
  give(best(a, s.found, 2, title), 'BON FLAIR')
  if (s.done >= 2) give(best(a, every(s.foolRounds), 1, title), 'SANS SCRUPULE')
  give(best(a, s.gulled, 2, title), 'GOBE-TOUT')
  give(best(a, s.houseGulled, 1, title), 'PIEGE MAISON')
  give(best(a, every(s.silent), 1, title), 'MYSTERIEUX')
  for (const p of a.players) {
    const i = p.id
    if (title[i] === '') title[i] = s.fooled[i] === 0 ? 'BONNE FOI' : s.gulled[i] === 0 ? 'TETE FROIDE' : 'BEAU PARLEUR'
    a.award(p, title[i])
  }
}

// Question sur deux lignes : en grand pendant l'intro et l'écriture, en petit au-dessus des cartes (G3, G2).
function drawQuestion(s, g, big) {
  const q = question(s)
  if (big) {
    g.text(q[1], 160, 30, 'white', { size: 2, align: 'center' })
    g.text(q[2], 160, 46, 'white', { size: 2, align: 'center' })
  } else {
    g.text(q[1], 160, 16, 'white', { align: 'center' })
    g.text(q[2], 160, 25, 'white', { align: 'center' })
  }
}

// Jauge du temps de la phase (ni chiffre ni chrono, G5) ; elle rougit à la fin (D7).
function bar(g, left, total, y, warn) {
  const k = Math.max(0, Math.min(1, left / total))
  g.rect(20, y, BAR_W, 4, 'panel')
  g.rect(21, y + 1, Math.max(1, Math.round((BAR_W - 2) * k)), 2, left <= warn ? 'red' : 'cyan')
}

function drawKamelo(s, g, a, x, y, scale) {
  const tint = KAMELO_TINTS[s.tint % KAMELO_TINTS.length]
  const bob = Math.round(Math.sin(a.t * 4)) * scale
  g.sprite(KAMELO, Math.round(x), Math.round(y + bob), { scale: scale, color: tint })
}

// Bandeau de la question : son rang, la finale ou la règle du moment.
function drawLabel(s, g) {
  let label = 'QUESTION ' + s.round + '/' + s.qCount
  let color = 'gray'
  if (isFinal(s) && s.qCount > 1) {
    label = 'FINALE : POINTS X2'
    color = 'orange'
  } else if (twistNow(s) >= 0) {
    label = TWIST_NAMES[s.twist]
    color = 'pink'
  }
  g.text(label, 160, 17, color, { align: 'center' })
}

// Intro et écriture : la fiche de la question, la consigne, Kamélo qui attend les bobards.
function drawWrite(s, g, a) {
  // G2 : une ligne de 26 caractères en taille 2 occupe x = 5 à 315 ; le cadre la contourne au lieu de la barrer.
  g.rect(2, 26, 316, 36, 'panel')
  g.frame(2, 26, 316, 36, 'gray')
  drawLabel(s, g)
  drawQuestion(s, g, true)
  if (s.phase === 'intro') {
    g.text('LISEZ BIEN...', 160, 76, 'yellow', { size: 2, align: 'center' })
    drawKamelo(s, g, a, 144, 104, 2)
    return
  }
  const left = s.writeSeconds - (a.t - s.phaseAt)
  bar(g, left, s.writeSeconds, 66, WRITE_WARN)
  g.text('ECRIVEZ UN BOBARD !', 160, 76, 'yellow', { size: 2, align: 'center' })
  g.text('SUR VOTRE TELEPHONE', 160, 94, 'gray', { align: 'center' })
  // G3 : trois mots au plus, la règle du moment est déjà nommée en haut de l'écran.
  if (twistNow(s) === TWIST_TRAP) g.text('PLUS DE PIEGES', 160, 150, 'pink', { align: 'center' })
  else if (twistNow(s) === TWIST_GOLD) g.text('MEILLEUR BOBARD +' + GOLD_BONUS, 160, 150, 'pink', { align: 'center' })
  else if (twistNow(s) === TWIST_HUNT) g.text('VERITE X2', 160, 150, 'pink', { align: 'center' })
  drawKamelo(s, g, a, 144, 112, 2)
}

// Rang d'une carte dans la révélation : vrai si son tampon est déjà tombé (au tableau, toutes le sont).
function revealed(s, k) {
  if (s.phase === 'scores' || s.phase === 'over') return true
  if (s.phase !== 'reveal') return false
  const at = s.revealList.indexOf(k)
  return at >= 0 && at <= s.revealAt
}

// Une carte : son numéro, le texte entier (R3) ; après le tampon, son auteur (R9), ses votants et sa couleur.
function drawCard(s, g, a, k) {
  const c = s.cards[k]
  const box = cardBox(s, k)
  const open = revealed(s, k)
  const now = s.phase === 'reveal' && s.revealList[s.revealAt] === k
  let edge = 'gray'
  if (open) edge = c.kind === 'truth' ? 'green' : 'red'
  // Défilé (R8) : la carte qui vient de se poser est encadrée jusqu'à la suivante, l'œil suit l'ordre de lecture.
  if (now || (s.phase === 'parade' && k === s.shown - 1)) edge = 'yellow'
  g.rect(box.x, box.y, CARD_W, CARD_H, 'panel')
  g.frame(box.x, box.y, CARD_W, CARD_H, edge)
  g.text('' + (k + 1), box.x + 4, box.y + 3, 'yellow')
  g.text(c.text, box.x + CARD_W / 2, box.y + 12, 'white', { align: 'center' })
  if (!open) return
  if (c.kind === 'lie') g.tag(a.players[c.owner], box.x + 46, box.y + 6)
  else if (c.kind === 'house') g.text(s.house, box.x + 46, box.y + 3, 'gray', { align: 'center' })
  else g.text('VRAI !', box.x + 46, box.y + 3, 'green', { align: 'center' })
  let j = 0
  for (const p of a.players) {
    if (s.vote[p.id] !== k) continue
    g.avatar(p, box.x + CARD_W - 7 - j * 8, box.y + 6, 6)
    j++
  }
  if (now && a.t - s.phaseAt - s.revealAt * REVEAL_STEP < 1.2) stamp(g, box, c.kind === 'truth')
}

// Coup de tampon : un grand mot posé sur la carte pendant un peu plus d'une seconde (G4).
function stamp(g, box, truth) {
  const word = truth ? 'VRAI' : 'BOBARD'
  const w = word.length * 12 + 8
  const x = Math.round(box.x + (CARD_W - w) / 2)
  g.rect(x, box.y + 3, w, 17, 'black')
  g.frame(x, box.y + 3, w, 17, truth ? 'green' : 'red')
  g.text(word, box.x + CARD_W / 2, box.y + 5, truth ? 'green' : 'red', { size: 2, align: 'center' })
}

function drawCards(s, g, a) {
  drawQuestion(s, g, false)
  // Kamélo guette en haut à droite et change de teinte à chaque coup de tampon.
  drawKamelo(s, g, a, 298, 16, 1)
  const n = s.phase === 'parade' ? s.shown : s.cards.length
  for (let k = 0; k < n; k++) drawCard(s, g, a, k)
  if (s.phase !== 'vote') return
  bar(g, VOTE_SECONDS - (a.t - s.phaseAt), VOTE_SECONDS, 32, VOTE_WARN)
  // E2 : on vote pour la vraie réponse, pas pour le bobard le plus drôle. La consigne se pose sous les cartes
  // quand la bande des pseudos lui laisse la place (huit cartes au plus) ; le téléphone la redit toujours.
  const last = cardBox(s, s.cards.length - 1)
  const y = last.y + CARD_H + 4
  if (y + 8 < STRIP_Y - 4) g.text('TROUVEZ LE VRAI !', 160, y, 'yellow', { align: 'center' })
}

// Bande des pseudos (B6), toujours visible ; pendant l'écriture et le vote, un carré dit qui a fini (R6),
// et un appui fait sauter le pseudo (C8).
function drawStrip(s, g, a) {
  const blink = Math.floor(a.t * 2) % 2 === 0
  for (const p of a.players) {
    const at = stripPos(a, p.id)
    const hop = a.t - s.poke[p.id] < POKE_SECONDS ? 2 : 0
    g.tag(p, at.x, at.y - hop)
    let ready = null
    if (s.phase === 'write') ready = s.wrote[p.id]
    if (s.phase === 'vote') ready = s.vote[p.id] >= 0
    if (ready !== null && a.connected(p)) g.rect(at.x - 31, at.y - 3, 5, 5, ready ? 'green' : blink ? 'gray' : 'panel')
  }
}

// Téléphone : la question et son bobard pendant l'écriture, son curseur et le joker pendant le vote (N11 : un
// choix secret et un indice), ses points ensuite. Rien ne s'y anime (N6).
function drawPhone(s, g, p, a) {
  const i = p.id
  const q = question(s)
  if (s.phase === 'intro' || s.phase === 'write') {
    g.text(q[1], 80, 8, 'white', { align: 'center' })
    g.text(q[2], 80, 18, 'white', { align: 'center' })
    if (s.phase === 'intro') g.text("REGARDE L'ECRAN", 80, 50, 'yellow', { align: 'center' })
    else if (!s.wrote[i]) {
      // E2 : un bobard, c'est une fausse réponse qui doit passer pour la vraie.
      g.text('INVENTE UNE FAUSSE', 80, 44, 'yellow', { align: 'center' })
      g.text('REPONSE CREDIBLE', 80, 54, 'yellow', { align: 'center' })
    } else {
      g.text('ENVOYE ! TON BOBARD :', 80, 44, 'green', { align: 'center' })
      g.text(s.lies[i], 80, 58, 'white', { align: 'center' })
    }
    return
  }
  if (s.joker === i && s.jokerCard >= 0 && (s.phase === 'parade' || s.phase === 'vote')) {
    g.rect(0, 70, 160, 20, 'panel')
    g.text('JOKER : CARTE ' + (s.jokerCard + 1) + ' FAUSSE', 80, 77, 'red', { align: 'center' })
  }
  if (s.phase === 'vote') {
    const voted = s.vote[i] >= 0
    const k = voted ? s.vote[i] : s.cursor[i]
    const c = s.cards[k]
    // E2 : le but du vote se lit là où l'on vote, au-dessus du numéro de la carte.
    if (!voted) g.text('TROUVE LE VRAI !', 80, 3, 'yellow', { align: 'center' })
    g.text((voted ? 'TON VOTE : CARTE ' : 'CARTE ') + (k + 1) + '/' + s.cards.length, 80, voted ? 10 : 15, voted ? 'green' : 'gray', { align: 'center' })
    if (c !== undefined) g.text(c.text, 80, 32, 'white', { align: 'center' })
    if (!voted) {
      for (const d of [-1, 1]) g.poly([[80 + d * 40, 50], [80 + d * 48, 55], [80 + d * 40, 60]], 'cyan')
      g.text('A = VOTER', 80, 52, 'gray', { align: 'center' })
    }
    return
  }
  if (s.phase === 'parade') {
    g.text("REGARDE L'ECRAN", 80, 20, 'yellow', { align: 'center' })
    g.text(s.wrote[i] ? 'TON BOBARD :' : 'PAS DE BOBARD', 80, 38, 'gray', { align: 'center' })
    if (s.wrote[i]) g.text(s.lies[i], 80, 50, 'white', { align: 'center' })
    return
  }
  g.text('+' + s.gained[i] + ' POINTS', 80, 20, s.gained[i] > 0 ? 'yellow' : 'gray', { size: 2, align: 'center' })
  if (s.phase !== 'reveal') {
    const k = s.cards.findIndex((c) => c.owner === i)
    const fooled = k >= 0 ? s.votes[k] : 0
    g.text(k >= 0 ? 'AMIS PIEGES : ' + fooled : 'PAS DE BOBARD', 80, 46, fooled > 0 ? 'green' : 'gray', { align: 'center' })
  }
}

// Robot : il écrit le bobard de la maison réservé à son siège ; au vote, il ne connaît pas la vérité et choisit,
// après un temps d'hésitation, une carte permise d'après son tirage du moment (s.salt, tiré par update).
// NOTE 2026-11 : six bobards de la maison pour huit sièges ; aux sièges 6 et 7, un robot qui reprendrait celui du
// siège 0 ou 1 poserait deux cartes identiques. Il laisse donc le SDK écrire sa phrase de robot (ASK.BOT_LINES).
function botInput(s, p, a) {
  const i = p.id
  if (s.phase === 'write') return i < HOUSE_LIES ? { text: question(s)[4 + ((s.houseBase + i) % HOUSE_LIES)] } : { x: 0, a: false }
  if (s.phase !== 'vote' || s.vote[i] >= 0 || a.t - s.phaseAt < BOT_VOTE_DELAY + i * BOT_VOTE_STAGGER) return { x: 0, a: false }
  const pool = range(s.cards.length).filter((k) => allowed(s, i, k))
  if (pool.length === 0) return { x: 0, a: false }
  const target = pool[s.salt[i] % pool.length]
  const tick = a.frame % 2 === 0
  if (s.cursor[i] === target) return { x: 0, a: tick }
  return { x: tick ? 1 : 0, a: false }
}

Arcadian.game({
  title: 'Gros Bobards',
  tagline: 'Invente des bobards crédibles, piège tes amis et démasque la vraie réponse',
  players: { min: 3, max: 8 },
  controls: 'lr+a',
  duration: 300,
  genre: ['bluff', 'libre'],
  tags: ['quiz', 'mensonge', 'ecriture', 'vote', 'culture'],
  style: 'papier',
  music: 'mystere',
  // NOTE 2026-11 : le bobard s'écrit au clavier du téléphone (a.ask) ; flèches et A ne servent qu'au vote,
  // d'où ces deux légendes, qui redisent l'a.tell du vote.
  howto: {
    aim: 'Trouve la vraie réponse et fais croire à ton bobard',
    pad: { lr: 'Choisir une réponse', a: 'Voter' },
    tips: ["Écris une fausse réponse qui a l'air vraie",'Chaque ami piégé par ton bobard te rapporte des points'],
  },
  // J3 : un bar met son nom sur les bobards de la maison ; 10 caractères pour tenir sur une carte.
  options: {
    house: { label: 'Nom de la maison', type: 'text', max: 10, default: 'LA MAISON' },
    questions: { label: 'Questions', type: 'range', min: 2, max: 3, default: 3 },
    writing: { label: "Temps d'écriture", type: 'range', min: 20, max: 40, default: 30 },
  },

  init(a) {
    const n = a.players.length
    const qCount = Math.max(2, Math.min(3, a.opt.questions || 3))
    // Trois thèmes différents, une question tirée dans chacun ; la règle du moment change d'une manche à l'autre.
    const themes = a.shuffle(range(THEMES))
    const qs = []
    for (let r = 0; r < qCount; r++) qs.push(a.pick(range(BANK.length).filter((k) => BANK[k][0] === themes[r])))
    // Au-delà de quatre joueurs, la maison n'a plus assez de bobards libres pour MAISON PIEGEE.
    const twists = n > TRAP_MAX_PLAYERS ? [TWIST_GOLD, TWIST_HUNT] : [TWIST_TRAP, TWIST_GOLD, TWIST_HUNT]
    const s = {
      round: 1, qCount: qCount, writeSeconds: Math.max(20, Math.min(40, a.opt.writing || 30)), house: a.opt.house,
      qs: qs, twist: a.pick(twists), phase: 'intro', phaseAt: 0, said: false, lastAnnounce: -ANNOUNCE_GAP,
      houseBase: 0, lies: [], wrote: [], cards: [], votes: [], truthCard: -1, shown: 0,
      cursor: fill(n, 0), lastX: fill(n, 0), vote: [], joker: -1, jokerCard: -1, salt: fill(n, 0),
      revealList: [], revealAt: -1, gained: [], tick: -1, done: 0, before: -1, tint: 0,
      fooled: fill(n, 0), found: fill(n, 0), gulled: fill(n, 0), houseGulled: fill(n, 0), bestLie: fill(n, 0),
      silent: fill(n, 0), foolRounds: fill(n, 0), poke: fill(n, -9), sfxFrame: 0, sfxCount: 0,
    }
    newQuestion(s, a)
    return s
  },

  update(s, a) {
    if (s.round === 1 && !s.said) for (const p of a.players) a.tell(p, 'FLECHES, A = VOTER')
    // C8 : hors du vote, un appui fait quand même sauter le pseudo du joueur sur la bande du bas.
    if (s.phase !== 'vote') {
      for (const p of a.players) {
        const x = a.input(p).x
        if (a.pressed(p, 'a') || (x !== 0 && s.lastX[p.id] === 0)) s.poke[p.id] = a.t
        s.lastX[p.id] = x
      }
    }
    if (s.phase === 'intro') stepIntro(s, a)
    else if (s.phase === 'write') stepWrite(s, a)
    else if (s.phase === 'parade') stepParade(s, a)
    else if (s.phase === 'vote') stepVote(s, a)
    else if (s.phase === 'reveal') stepReveal(s, a)
    else if (s.phase === 'scores') stepScores(s, a)
    const base = s.phase === 'vote' ? 0.8 : s.phase === 'reveal' ? 0.7 : s.phase === 'write' ? 0.4 : 0.5
    a.intensity(Math.min(1, base + (isFinal(s) ? 0.2 : 0)))
  },

  draw(s, g, a) {
    g.clear('bg')
    if (s.phase === 'intro' || s.phase === 'write') drawWrite(s, g, a)
    else drawCards(s, g, a)
    drawStrip(s, g, a)
  },

  phone(s, g, p, a) {
    g.clear('bg')
    drawPhone(s, g, p, a)
  },

  bot(s, p, a) {
    return botInput(s, p, a)
  },
})
