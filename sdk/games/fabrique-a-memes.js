// Rôle : jeu officiel « Fabrique à Mèmes », exemple de référence pour la saisie (SPEC §17) : chacun légende une image
//   absurde sur son téléphone, les mèmes défilent sur le grand écran, puis on vote pour le meilleur.
// Contrat : sdk/SPEC.md, règles A à N et R ; temps réel, §13 écran privé (son image, son vote), §17 a.ask et a.answer.
// Invariants : tout ce qui change vit dans `s` ; draw et phone ne modifient jamais `s` ; une légende ne passe que par
//   g.text, entière (R3) ; l'auteur d'un mème reste caché jusqu'aux résultats (R9) ; on ne vote jamais pour le sien.
// Testé par : node sdk/validator/cli.js sdk/games/fabrique-a-memes.js, puis node scripts/make-shots.js fabrique-a-memes.

// NOTE 2026-11 : tout le monde écrit en même temps (temps réel) plutôt que chacun son tour : à huit, attendre
// sept légendes l'une après l'autre ferait une manche de dix minutes. Deux lignes par mème, le haut puis le bas,
// comme les mèmes qu'on connaît ; 26 caractères chacune, la plus longue tient en taille 2 sur l'écran (R5).
const ROUNDS = 3
const ASK_TOP = 'TEXTE DU HAUT ?'
const ASK_BOTTOM = 'TEXTE DU BAS ?'

// Durées en secondes. Pire cas à 8 joueurs qui ne font rien : 3 × (40 + 8 × 3,5 + 15 + 3,5 + 4) = 271,5 s,
// sous les 300 s de la manche : le dernier tour finit toujours avant le chrono.
const WRITE_SECONDS = 40
const BANNER_SECONDS = 2.5
const SHOW_SECONDS = 3.5
const VOTE_SECONDS = 15
const WINNER_SECONDS = 3.5
const BOARD_SECONDS = 4

// Points : un vote reçu vaut 10, le mème du tour gagne 20 de plus ; tout compte double au dernier tour (D6, E6).
const VOTE_POINTS = 10
const WIN_BONUS = 20
const FINAL_MULTIPLIER = 2

// Robots : ils votent après ce délai, un peu décalé d'un robot à l'autre, pour qu'on les voie réfléchir.
const BOT_VOTE_DELAY = 2.5
const BOT_VOTE_STAGGER = 0.8
const SFX_WINDOW = 60
const SFX_MAX = 6

// Une scène se dessine dans un repère de 160 × 72 unités : facteur 2 sur l'écran commun (320 × 144 sous le
// bandeau), 1 sur le téléphone (bande de 18 pixels libre en dessous), 0,5 pour les vignettes du tableau.
const SCENE_W = 160
const SCENE_H = 72
const BIG_Y = 15
const BIG_K = 2
const GROUND_Y = 54
const STRIP_Y = 162
const STRIP_ROW = 10
const STRIP_COLS = 4
const BOARD_COLS = 4
const BOARD_W = 80
const BOARD_H = 72
const BOARD_Y = 16
const TIMER_H = 2

// Lignes de remplacement pour qui n'a rien écrit (R4) ; elles servent aussi aux robots. Paires haut / bas,
// valables sur n'importe quelle image, 26 caractères au plus, caractères de G1 seulement. 32 paires : à 8 joueurs,
// les 24 mèmes d'une manche reçoivent chacun la leur (captionOf), sans répétition.
const CAPTIONS = [
  ['MOI LUNDI MATIN', 'MOI VENDREDI SOIR'],
  ['QUAND LE WIFI COUPE', 'EN PLEIN MATCH'],
  ['PERSONNE :', 'ABSOLUMENT PERSONNE :'],
  ['LE PLAN', 'LA REALITE'],
  ["QUAND T'AS RIEN ECRIT", "MAIS QUE T'ES FIER"],
  ['MOI AU REGIME', 'LA PIZZA A MINUIT'],
  ['QUAND LE PROF DIT', "C'EST NOTE"],
  ['MA TETE EN EXAMEN', "QUAND J'AI PAS REVISE"],
  ["QUAND TU DIS J'ARRIVE", "MAIS T'ES ENCORE AU LIT"],
  ['ON EN A A LA MAISON', 'CELUI DE LA MAISON :'],
  ['QUAND LE GPS DIT', 'FAITES DEMI-TOUR'],
  ['MOI QUI RANGE MA CHAMBRE', 'EN 4 SECONDES'],
  ["ON M'A DIT DE ME DETENDRE", "ALORS J'AI FAIT CA"],
  ['QUAND LA SONNERIE RETENTIT', "ET QUE C'ETAIT UN TEST"],
  ['TOUT VA BIEN', 'TOUT VA TRES BIEN'],
  ['MON CERVEAU A 3H DU MATIN', 'ET SI ON PENSAIT A CA ?'],
  ['QUAND TU TROUVES 2 EUROS', 'DANS TON VIEUX JEAN'],
  ['MOI QUI FAIS DU SPORT', 'UNE FOIS PAR AN'],
  ['LES AUTRES EN VACANCES', 'MOI EN VACANCES'],
  ["QUAND QUELQU'UN DIT", 'JUSTE UNE DERNIERE PARTIE'],
  ['QUAND LA BATTERIE', 'EST A 1 %'],
  ['MOI A LA PISCINE', 'JUSTE APRES MANGER'],
  ['LE CHEF : ON SE DETEND', 'TOUT LE MONDE :'],
  ['QUAND TU ENTENDS', 'LE CAMION DE GLACES'],
  ['QUAND ON ME DIT NON', "MAIS QUE J'INSISTE"],
  ['MOI AU KARAOKE', 'APRES DEUX SIROPS'],
  ['QUAND TU RATES LE BUS', 'DE 2 SECONDES'],
  ['LA PHOTO DE PROFIL', 'LA VRAIE VIE'],
  ['LE FILM COMMENCE', 'LE POP-CORN EST DEJA FINI'],
  ["ON M'A DEMANDE", 'DE SURVEILLER LE GATEAU'],
  ['QUAND TU DANSES', 'ET QUE PERSONNE NE REGARDE'],
  ['MOI QUI EXPLIQUE LE JEU', "PERSONNE N'ECOUTE"],
]

// Héros des scènes, 14 × 14, dessinés à 2 unités par pixel. Tous originaux : un chat, un robot, un pigeon, une
// vache, un extraterrestre, un fantôme, un dinosaure, une patate et une mamie.
const HEROES = [
  [
    '..o........o..',
    '.ooo......ooo.',
    '.oooooooooooo.',
    'oowwoooooowwoo',
    'oowkoooooowkoo',
    'oooooooooooooo',
    'ooooooppoooooo',
    '.ooooowwooooo.',
    '..oooooooooo..',
    '...owwwwwwo...',
    '...owwwwwwo...',
    '...oooooooo...',
    '...oo....oo...',
    '...ww....ww...',
  ],
  [
    '......yy......',
    '......ss......',
    '..ssssssssss..',
    '..skkkkkkkks..',
    '..skcckkccks..',
    '..skkkkkkkks..',
    '..skkrrrrkks..',
    '..ssssssssss..',
    '.....ssss.....',
    'ss.bbbbbbbb.ss',
    'sssbbwwwwbbsss',
    '...bbbbbbbb...',
    '...ss....ss...',
    '..sss....sss..',
  ],
  [
    '....sss.......',
    '...sssss......',
    '..ssskss......',
    'yysssssss.....',
    '...vvvsss.....',
    '...gvvsssss...',
    '...ssssssssss.',
    '..sssswwsssss.',
    '..ssswwwwssss.',
    '...ssswwsssss.',
    '....ssssssss..',
    '......ss......',
    '......oo......',
    '.....oo.oo....',
  ],
  [
    '..y........y..',
    '..ywwwwwwwwy..',
    '.wwwwwwwwwwww.',
    'wwwkwwwwwwkwww',
    'wkkwwwwwwwwkkw',
    '.wwwwwwwwwwww.',
    '..pppppppppp..',
    '..ppkppppkpp..',
    '...pppppppp...',
    '..wwkkwwwwkw..',
    '.wwkkwwwwwwww.',
    '.wwwwwwkkwwww.',
    '..ww......ww..',
    '..ss......ss..',
  ],
  [
    '...g......g...',
    '....g....g....',
    '...gggggggg...',
    '..gggggggggg..',
    '.gkkkggggkkkg.',
    '.gkwkggggkwkg.',
    '..gggggggggg..',
    '...gggkkggg...',
    '....gggggg....',
    '..vvvvvvvvvv..',
    '.gvvvvvvvvvvg.',
    '...vvvvvvvv...',
    '...gg....gg...',
    '..ggg....ggg..',
  ],
  [
    '....wwwwww....',
    '..wwwwwwwwww..',
    '.wwwwwwwwwwww.',
    '.wwkkwwwwkkww.',
    '.wwkkwwwwkkww.',
    'wwpwwwwwwwwpww',
    'wwwwwkkkkwwwww',
    'wwwwwkkkkwwwww',
    'wwwwwwwwwwwwww',
    'wwwwwwwwwwwwww',
    'wwwwwwwwwwwwww',
    'wwwwwwwwwwwwww',
    'ww.www..www.ww',
    'w...w....w...w',
  ],
  [
    '.......ggggg..',
    '......gggkggg.',
    '......gggggggg',
    '......ggggwwww',
    '......ggggg...',
    'g....gggggg...',
    'gg..ggggggggg.',
    'gggggggyyyg...',
    '.ggggggyyyg...',
    '..gggggyyygg..',
    '...gggggggg...',
    '....ggg.ggg...',
    '....gg...gg...',
    '...ggg..ggg...',
  ],
  [
    '....yyyyyy....',
    '..yyyyyyyyyy..',
    '.yyyoyyyyyyyy.',
    '.yykwyyyykwyy.',
    'yyykkyyyykkyyy',
    'yyyyyyyyyyyyyy',
    'yyyykkkkkyyyyy',
    'yyyyyyrryyyoyy',
    '.yyyyyyyyyyyy.',
    '.yyoyyyyyyyyy.',
    '..yyyyyyyyyy..',
    '....yyyyyy....',
    '....w....w....',
    '...ww....ww...',
  ],
  [
    '.....sss......',
    '....sssss.....',
    '...sssssss....',
    '...swwwwws....',
    '...ckcwckc....',
    '...wwwwwww....',
    '...wwpppww....',
    '....wwwww.....',
    '..vvvvvvvvv...',
    '.vvvvwwvvvvv.s',
    '.wvvvvvvvvvw.s',
    '..vvvvvvvvv..s',
    '...ww...ww...s',
    '..kkk..kkk..ss',
  ],
]

// Objets des scènes, 10 de large : canard, pizza, baguette, téléphone, gâteau, chaussette, parapluie, coupe,
// croissant, ananas. La combinaison héros, lieu, objet et situation donne des centaines d'images (9 × 8 × 10 × 5).
const PROPS = [
  [
    '...yyy....',
    '..yyyyy...',
    '..ykyyyoo.',
    '..yyyyyoo.',
    '...yyy....',
    'y.yyyyyy..',
    'yyyyyyyyy.',
    'yyyyyyyyy.',
    '.yyyyyyy..',
    '.bbbbbbbb.',
  ],
  [
    'oooooooooo',
    'oyyyyyyyyo',
    '.yyryyyry.',
    '.yrrryyyy.',
    '..yryyyy..',
    '..yyyyry..',
    '...yyyy...',
    '...yyry...',
    '....yy....',
    '....y.....',
  ],
  [
    '........oo',
    '.......ooo',
    '......owo.',
    '.....ooo..',
    '....owo...',
    '...ooo....',
    '..owo.....',
    '.ooo......',
    'ooo.......',
    'oo........',
  ],
  [
    '..ssssss..',
    '..sccccs..',
    '..sccccs..',
    '..scwccs..',
    '..sccccs..',
    '..sccccs..',
    '..sccccs..',
    '..ssssss..',
    '..sswwss..',
    '..ssssss..',
  ],
  [
    '....y.....',
    '....w.....',
    '....w.....',
    '.pppppppp.',
    'pwpwpwpwpp',
    'wwwwwwwwww',
    'pppppppppp',
    'wwwwwwwwww',
    'oooooooooo',
    '.ssssssss.',
  ],
  [
    '...wwww...',
    '...rrrr...',
    '...wwww...',
    '...rrrr...',
    '...wwww...',
    '...wwwww..',
    '...wwwwww.',
    '..wwwwwwww',
    '..wwwwwwrr',
    '...wwwwrr.',
  ],
  [
    '....pp....',
    '..pwpppp..',
    '.pwpppppp.',
    'pppppppppp',
    '....s.....',
    '....s.....',
    '....s.....',
    '....s.....',
    '....s...s.',
    '.....sss..',
  ],
  [
    'yyyyyyyyyy',
    'y.yyyyyy.y',
    'y.yywyyy.y',
    '.yyywyyyy.',
    '..yyyyyy..',
    '...yyyy...',
    '....yy....',
    '....yy....',
    '..oooooo..',
    '..oooooo..',
  ],
  [
    '....oo....',
    '...oyyo...',
    '.oooyyooo.',
    'oyyoyyoyyo',
    'oyyoyyoyyo',
    'oyyooooyyo',
    'oyo....oyo',
    'oo......oo',
    'o........o',
    '..........',
  ],
  [
    '...g.g....',
    '..g.gg.g..',
    '...gggg...',
    '....gg....',
    '..yyyyyy..',
    '.yoyyoyyo.',
    '.yyoyyoyy.',
    '.yoyyoyyo.',
    '.yyoyyoyy.',
    '..yyyyyy..',
  ],
]

// Étoiles du décor lunaire, en unités de scène.
const STARS = [[12, 8], [40, 20], [70, 6], [100, 16], [150, 34], [88, 34], [24, 30], [146, 4]]
const PLACES = 8

// Une vue place la scène : origine (x, y) en pixels, facteur k (2 écran commun, 1 téléphone, 0,5 vignette),
// et `live` : faux sur le téléphone, qui ne s'anime pas (N6).
function box(g, v, x, y, w, h, color) {
  g.rect(v.x + x * v.k, v.y + y * v.k, Math.max(1, w * v.k), Math.max(1, h * v.k), color)
}
function disc(g, v, x, y, r, color) {
  g.circle(v.x + x * v.k, v.y + y * v.k, Math.max(1, r * v.k), color)
}
function peak(g, v, x, y, w, h, color) {
  g.poly([[v.x + x * v.k, v.y + (y + h) * v.k], [v.x + (x + w / 2) * v.k, v.y + y * v.k], [v.x + (x + w) * v.k, v.y + (y + h) * v.k]], color)
}

// Huit lieux : plage, lune, cuisine, bureau, forêt, concert, ville la nuit, salle de classe.
function drawPlace(g, v, place) {
  if (place === 0) {
    box(g, v, 0, 0, SCENE_W, GROUND_Y, 'blue')
    disc(g, v, 132, 14, 8, 'yellow')
    box(g, v, 0, 40, SCENE_W, 14, 'cyan')
    box(g, v, 0, 44, SCENE_W, 1, 'white')
    box(g, v, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, 'yellow')
    box(g, v, 20, 63, 4, 2, 'orange')
    box(g, v, 128, 60, 5, 2, 'orange')
  } else if (place === 1) {
    box(g, v, 0, 0, SCENE_W, SCENE_H, 'bg')
    for (const st of STARS) box(g, v, st[0], st[1], 1, 1, 'white')
    disc(g, v, 128, 18, 10, 'blue')
    disc(g, v, 124, 15, 4, 'green')
    box(g, v, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, 'gray')
    disc(g, v, 30, 63, 4, 'panel')
    disc(g, v, 120, 65, 5, 'panel')
  } else if (place === 2) {
    box(g, v, 0, 0, SCENE_W, GROUND_Y, 'panel')
    box(g, v, 110, 6, 30, 24, 'white')
    box(g, v, 112, 8, 26, 20, 'cyan')
    box(g, v, 124, 8, 2, 20, 'white')
    box(g, v, 0, 40, SCENE_W, 14, 'gray')
    box(g, v, 0, 39, SCENE_W, 2, 'white')
    box(g, v, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, 'white')
    // Carrelage en damier : une rangée décalée d'un carreau sur l'autre.
    for (let i = 0; i < 20; i++) box(g, v, (i % 10) * 16 + (i >= 10 ? 8 : 0), GROUND_Y + (i >= 10 ? 9 : 0), 8, 9, 'gray')
  } else if (place === 3) {
    box(g, v, 0, 0, SCENE_W, GROUND_Y, 'panel')
    disc(g, v, 30, 14, 6, 'white')
    box(g, v, 30, 10, 1, 4, 'black')
    box(g, v, 30, 14, 3, 1, 'black')
    box(g, v, 110, 20, 24, 16, 'gray')
    box(g, v, 112, 22, 20, 11, 'cyan')
    box(g, v, 96, 36, 56, 4, 'orange')
    box(g, v, 100, 40, 3, 14, 'orange')
    box(g, v, 146, 40, 3, 14, 'orange')
    box(g, v, 140, 28, 8, 8, 'orange')
    disc(g, v, 144, 24, 6, 'green')
    box(g, v, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, 'gray')
  } else if (place === 4) {
    box(g, v, 0, 0, SCENE_W, GROUND_Y, 'cyan')
    disc(g, v, 80, 10, 6, 'white')
    for (const tx of [-6, 18, 116, 140]) {
      box(g, v, tx + 11, 40, 4, 14, 'orange')
      peak(g, v, tx, 8, 26, 34, 'green')
    }
    box(g, v, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, 'green')
    box(g, v, 0, GROUND_Y, SCENE_W, 2, 'yellow')
  } else if (place === 5) {
    box(g, v, 0, 0, SCENE_W, SCENE_H, 'bg')
    g.alpha(0.35)
    peak(g, v, 6, 0, 48, GROUND_Y, 'yellow')
    peak(g, v, 106, 0, 48, GROUND_Y, 'pink')
    g.alpha(1)
    box(g, v, 2, 28, 16, 26, 'gray')
    box(g, v, 142, 28, 16, 26, 'gray')
    disc(g, v, 10, 38, 4, 'panel')
    disc(g, v, 150, 38, 4, 'panel')
    box(g, v, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, 'purple')
    box(g, v, 0, GROUND_Y, SCENE_W, 2, 'white')
  } else if (place === 6) {
    box(g, v, 0, 0, SCENE_W, GROUND_Y, 'panel')
    disc(g, v, 22, 12, 7, 'white')
    for (const b of [[70, 14, 22, 40], [96, 24, 18, 30], [118, 8, 26, 46], [146, 28, 14, 26]]) box(g, v, b[0], b[1], b[2], b[3], 'purple')
    for (const w of [[74, 18], [84, 28], [100, 30], [122, 14], [132, 32], [150, 34], [126, 42]]) box(g, v, w[0], w[1], 4, 4, 'yellow')
    box(g, v, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, 'bg')
    for (let i = 0; i < 6; i++) box(g, v, 6 + i * 28, 62, 12, 2, 'white')
  } else {
    box(g, v, 0, 0, SCENE_W, GROUND_Y, 'gray')
    box(g, v, 56, 4, 98, 36, 'orange')
    box(g, v, 58, 6, 94, 32, 'panel')
    if (v.k >= 1) g.text('2+2=5', v.x + 105 * v.k, v.y + 14 * v.k, 'white', { size: v.k, align: 'center' })
    box(g, v, 70, 30, 30, 1, 'white')
    box(g, v, 0, GROUND_Y, SCENE_W, SCENE_H - GROUND_Y, 'orange')
    box(g, v, 0, GROUND_Y, SCENE_W, 1, 'yellow')
  }
}

// Situation de la scène : 0 il tient l'objet, 1 l'objet sur la tête, 2 l'objet géant, 3 il en pleut, 4 face à face.
// Les positions de drawScene sont en unités de scène, propres à chaque situation.
const TWISTS = 5
const HERO_UNITS = 28
const PROP_UNITS = 20
const RAIN_XS = [18, 72, 126]
const RAIN_YS = [4, 12, 2]
const OUTLINE = [[-1, 0], [1, 0], [0, -1], [0, 1]]

// Sprite placé en unités de scène ; l'échelle suit le facteur de la vue.
function art(g, v, rows, x, y, scale, flip) {
  g.sprite(rows, Math.round(v.x + x * v.k), Math.round(v.y + y * v.k), { scale: Math.max(1, scale * v.k), flipX: flip })
}

function drawScene(g, v, sc, t) {
  drawPlace(g, v, sc.place)
  // Le héros respire d'une unité sur l'écran commun ; le téléphone reste fixe (N6).
  const bob = v.live ? Math.round(Math.sin(t * 5)) : 0
  const hy = GROUND_Y - HERO_UNITS + bob
  const hero = HEROES[sc.hero]
  const prop = PROPS[sc.prop]
  if (sc.twist === 0) {
    art(g, v, hero, 46, hy, 2, false)
    art(g, v, prop, 74, GROUND_Y - PROP_UNITS - 4 + bob, 2, false)
  } else if (sc.twist === 1) {
    art(g, v, hero, 66, hy, 2, false)
    art(g, v, prop, 70, hy - PROP_UNITS + 4, 2, false)
  } else if (sc.twist === 2) {
    art(g, v, hero, 26, hy, 2, true)
    art(g, v, prop, 86, GROUND_Y - PROP_UNITS * 2, 4, false)
  } else if (sc.twist === 3) {
    art(g, v, hero, 66, hy, 2, false)
    for (let i = 0; i < RAIN_XS.length; i++) {
      const fall = v.live ? (t * 14 + i * 11) % 30 : RAIN_YS[i]
      art(g, v, prop, RAIN_XS[i], fall, 1, i === 1)
    }
  } else {
    art(g, v, hero, 28, hy, 2, false)
    art(g, v, HEROES[sc.mate], 104, GROUND_Y - HERO_UNITS - bob, 2, true)
    art(g, v, prop, 70, GROUND_Y - PROP_UNITS, 2, false)
  }
}

// Texte de mème, blanc cerné de noir et centré ; une légende passe toujours entière par g.text (R3).
function memeText(g, str, x, y, size) {
  if (str === '') return
  for (const d of OUTLINE) g.text(str, x + d[0], y + d[1], 'black', { size: size, align: 'center' })
  g.text(str, x, y, 'white', { size: size, align: 'center' })
}

// Le mème complet : la scène, puis le texte du haut et celui du bas. Taille 2 à l'écran commun, 1 au téléphone.
function drawMeme(g, v, s, who, t) {
  drawScene(g, v, s.scenes[who], t)
  const size = v.k >= 2 ? 2 : 1
  const cx = v.x + (SCENE_W * v.k) / 2
  memeText(g, s.tops[who], cx, v.y + 2 * v.k, size)
  memeText(g, s.bottoms[who], cx, v.y + SCENE_H * v.k - 7 * size - 2 * v.k, size)
}

function range(n) {
  const r = []
  for (let i = 0; i < n; i++) r.push(i)
  return r
}

// Une scène différente par joueur : héros, lieux et objets tirés sans remise, situation au hasard.
function makeScenes(a) {
  const heroes = a.shuffle(range(HEROES.length))
  const places = a.shuffle(range(PLACES))
  const props = a.shuffle(range(PROPS.length))
  return a.players.map((p, i) => {
    const hero = heroes[i % heroes.length]
    return {
      hero: hero,
      mate: (hero + a.randInt(1, HEROES.length - 1)) % HEROES.length,
      place: places[i % places.length],
      prop: props[i % props.length],
      twist: a.randInt(0, TWISTS - 1),
    }
  })
}

// H2 : six sons par seconde au plus, quand huit joueurs finissent d'écrire ou votent au même pas.
function sound(s, a, name) {
  if (a.frame - s.sfxFrame >= SFX_WINDOW) {
    s.sfxFrame = a.frame
    s.sfxCount = 0
  }
  if (s.sfxCount >= SFX_MAX) return
  s.sfxCount++
  a.sfx(name)
}

// Paire de légendes d'un siège pour ce tour : un robot l'écrit, un joueur muet la reçoit (jamais les deux).
function captionOf(s, id) {
  return CAPTIONS[(s.capBase + (s.round - 1) * 8 + id) % CAPTIONS.length]
}

function fill(n, v) {
  const r = []
  for (let i = 0; i < n; i++) r.push(v)
  return r
}

function newRound(s, a) {
  const n = a.players.length
  s.phase = 'write'
  s.phaseAt = a.t
  s.scenes = makeScenes(a)
  s.tops = fill(n, '')
  s.bottoms = fill(n, '')
  s.done = fill(n, false)
  s.order = []
  s.shown = -1
  s.vote = fill(n, -1)
  s.votes = fill(n, 0)
  s.gained = fill(n, 0)
  s.best = -1
  for (const p of a.players) a.tell(p, 'REGARDE TON ECRAN')
}

function everyone(s, a, list) {
  for (const p of a.players) if (a.connected(p) && !list[p.id]) return false
  return true
}

// Écriture : chacun écrit le haut, puis le bas. Le champ se redemande à chaque pas sans rien changer (SPEC 17).
function stepWrite(s, a) {
  for (const p of a.players) {
    const i = p.id
    if (s.done[i]) continue
    const first = s.tops[i] === ''
    a.ask(p, { text: first ? ASK_TOP : ASK_BOTTOM, max: 26 })
    const txt = a.answer(p)
    if (txt === null) continue
    if (first) s.tops[i] = txt
    else {
      s.bottoms[i] = txt
      s.done[i] = true
      sound(s, a, 'blip')
      a.rumble(p, 60)
    }
  }
  if (!everyone(s, a, s.done) && a.t - s.phaseAt < WRITE_SECONDS) return
  // R4 : les champs se ferment, et qui n'a rien écrit reçoit une légende de la maison.
  for (const p of a.players) {
    a.ask(p, null)
    if (s.tops[p.id] === '' && s.bottoms[p.id] === '') {
      const pair = captionOf(s, p.id)
      s.tops[p.id] = pair[0]
      s.bottoms[p.id] = pair[1]
    }
  }
  s.order = a.shuffle(range(a.players.length))
  s.phase = 'show'
  s.phaseAt = a.t
}

// Défilé : un mème toutes les 3,5 s, auteur caché (R8, R9).
function stepShow(s, a) {
  const at = Math.floor((a.t - s.phaseAt) / SHOW_SECONDS)
  if (at !== s.shown && at < s.order.length) {
    s.shown = at
    sound(s, a, 'jump')
  }
  if (at < s.order.length) return
  s.phase = 'vote'
  s.phaseAt = a.t
  for (const p of a.players) {
    s.cursor[p.id] = nextChoice(s, p.id, -1, 1)
    s.lastX[p.id] = a.input(p).x
    a.tell(p, 'FLECHES, A = VOTER')
  }
}

// Rang suivant dans l'ordre du défilé, dans le sens dir, en sautant son propre mème.
function nextChoice(s, id, from, dir) {
  const n = s.order.length
  let at = from
  for (let k = 0; k < n; k++) {
    at = (at + dir + n) % n
    if (s.order[at] !== id) return at
  }
  return 0
}

// Vote : gauche et droite parcourent les mèmes sur le téléphone, A vote. Un vote donné ne se reprend pas.
function stepVote(s, a) {
  for (const p of a.players) {
    const i = p.id
    if (s.vote[i] >= 0) continue
    const x = a.input(p).x
    if (x !== 0 && s.lastX[i] === 0) s.cursor[i] = nextChoice(s, i, s.cursor[i], x > 0 ? 1 : -1)
    s.lastX[i] = x
    if (a.pressed(p, 'a') && s.order[s.cursor[i]] !== i) {
      s.vote[i] = s.order[s.cursor[i]]
      sound(s, a, 'blip')
      a.rumble(p, 80)
    }
  }
  const voted = s.vote.map((v) => v >= 0)
  if (everyone(s, a, voted) || a.t - s.phaseAt >= VOTE_SECONDS) tally(s, a)
}

// Points du tour : 10 par vote reçu, 20 de plus pour le ou les plus votés, le double au dernier tour.
function tally(s, a) {
  const mult = s.round === ROUNDS ? FINAL_MULTIPLIER : 1
  for (const v of s.vote) if (v >= 0) s.votes[v]++
  let most = 0
  for (const c of s.votes) most = Math.max(most, c)
  for (const p of a.players) {
    let pts = s.votes[p.id] * VOTE_POINTS * mult
    if (most > 0 && s.votes[p.id] === most) pts += WIN_BONUS * mult
    s.gained[p.id] = pts
    if (pts > 0) a.addScore(p, pts)
  }
  // Mème mis en avant : le plus voté, le premier du défilé en cas d'égalité. Sans aucun vote, on passe au tableau.
  s.best = -1
  for (const id of s.order) if (s.best < 0 && most > 0 && s.votes[id] === most) s.best = id
  s.phase = s.best >= 0 ? 'win' : 'board'
  s.phaseAt = a.t
  sound(s, a, 'power')
  if (s.best < 0) boardPopups(s, a)
}

// Case du tableau des résultats d'un mème, d'après son rang dans le défilé ; chaque rangée est centrée.
function boardCell(s, id) {
  const n = s.order.length
  const j = Math.max(0, s.order.indexOf(id))
  const row = Math.floor(j / BOARD_COLS)
  const inRow = Math.min(BOARD_COLS, n - row * BOARD_COLS)
  const rows = Math.ceil(n / BOARD_COLS)
  const y0 = rows > 1 ? BOARD_Y : BOARD_Y + BOARD_H / 2
  return { x: (SCREEN_W - inRow * BOARD_W) / 2 + (j % BOARD_COLS) * BOARD_W, y: y0 + row * BOARD_H }
}

function boardPopups(s, a) {
  for (const p of a.players) {
    if (s.gained[p.id] <= 0) continue
    const c = boardCell(s, p.id)
    a.popup(c.x + BOARD_W / 2, c.y + 30, '+' + s.gained[p.id], 'yellow')
  }
}

function stepResults(s, a) {
  if (s.phase === 'win' && a.t - s.phaseAt >= WINNER_SECONDS) {
    s.phase = 'board'
    s.phaseAt = a.t
    boardPopups(s, a)
  } else if (s.phase === 'board' && a.t - s.phaseAt >= BOARD_SECONDS) {
    if (s.round >= ROUNDS) {
      s.phase = 'over'
      a.end()
    } else {
      s.round++
      newRound(s, a)
    }
  }
}

// Vue de l'écran commun : la scène prend toute la largeur sous le bandeau, au-dessus de la bande des pseudos.
const BIG = { x: 0, y: BIG_Y, k: BIG_K, live: true }
const SCREEN_W = SCENE_W * BIG_K
const VOTE_CYCLE = 2.5
const SHEET_W = 30
const SHEET_H = 36
const SHEET_Y = 108

// Jauge du temps de la phase (ni chiffre ni chrono, G5).
function bar(g, s, a, seconds, y) {
  const left = Math.max(0, 1 - (a.t - s.phaseAt) / seconds)
  g.rect(20, y, 280, TIMER_H + 2, 'panel')
  g.rect(21, y + 1, Math.max(1, Math.round(278 * left)), TIMER_H, left < 0.25 ? 'orange' : 'cyan')
}

function badge(g, num) {
  g.rect(4, 78, 20, 20, 'black')
  g.frame(4, 78, 20, 20, 'white')
  g.text('' + num, 14, 82, 'yellow', { size: 2, align: 'center' })
}

// Pendant l'écriture, l'écran commun ne montre ni les images ni les textes : la surprise reste pour le défilé.
// Une feuille par joueur, dans l'ordre de la bande des pseudos : griffonnée tant qu'il écrit, légendée quand il a fini.
function drawWriting(s, g, a) {
  g.rect(0, BIG_Y, SCREEN_W, SCENE_H * BIG_K, 'panel')
  const pulse = a.t - s.phaseAt < BANNER_SECONDS && Math.floor(a.t * 3) % 2 === 0
  g.text('TOUR ' + s.round + '/' + ROUNDS, 160, 22, pulse ? 'white' : 'yellow', { size: 3, align: 'center' })
  if (s.round === ROUNDS) g.text('DERNIER TOUR : POINTS X2', 160, 48, 'orange', { align: 'center' })
  g.text('ECRIVEZ VOS MEMES !', 160, 60, 'white', { size: 2, align: 'center' })
  g.text('SUR VOTRE TELEPHONE', 160, 78, 'gray', { align: 'center' })
  bar(g, s, a, WRITE_SECONDS, 92)
  const n = a.players.length
  for (const p of a.players) {
    const x = Math.round((SCREEN_W / n) * (p.id + 0.5)) - SHEET_W / 2
    const done = s.done[p.id]
    g.frame(x - 2, SHEET_Y - 2, SHEET_W + 4, SHEET_H + 4, p.color)
    g.rect(x, SHEET_Y, SHEET_W, SHEET_H, done ? 'white' : 'gray')
    if (done) {
      g.rect(x + 3, SHEET_Y + 3, SHEET_W - 6, 3, 'black')
      g.rect(x + 3, SHEET_Y + SHEET_H - 6, SHEET_W - 6, 3, 'black')
      g.rect(x + SHEET_W - 7, SHEET_Y + 14, 4, 4, 'green')
    } else if (a.connected(p)) {
      // Griffonnage qui avance puis s'efface, décalé d'une feuille à l'autre.
      for (let l = 0; l < 3; l++) {
        const w = Math.round(((a.t * 9 + p.id * 5 + l * 7) % (SHEET_W - 6)))
        g.rect(x + 3, SHEET_Y + 6 + l * 9, Math.max(1, w), 2, 'white')
      }
    }
  }
}

function drawWinner(s, g, a) {
  drawMeme(g, BIG, s, s.best, a.t)
  g.rect(96, 110, 128, 28, 'black')
  g.frame(96, 110, 128, 28, 'yellow')
  g.text('MEME DU TOUR !', 160, 114, 'yellow', { align: 'center' })
  g.tag(a.players[s.best], 160, 129)
}

// Résultats : chaque mème en vignette, son auteur enfin révélé (R9) et ses votes.
function drawBoard(s, g, a) {
  for (const id of s.order) {
    const c = boardCell(s, id)
    drawScene(g, { x: c.x, y: c.y, k: 0.5, live: false }, s.scenes[id], a.t)
    g.frame(c.x + 1, c.y, BOARD_W - 2, SCENE_H / 2, id === s.best ? 'yellow' : 'gray')
    g.tag(a.players[id], c.x + BOARD_W / 2, c.y + 44)
    const v = s.votes[id]
    g.text(v + (v > 1 ? ' VOTES' : ' VOTE'), c.x + BOARD_W / 2, c.y + 54, v > 0 ? 'white' : 'gray', { align: 'center' })
  }
}

// Bande des pseudos (B6), toujours visible ; pendant l'écriture et le vote, un carré dit qui a fini (R6).
function drawStrip(s, g, a) {
  const n = a.players.length
  const rows = Math.ceil(n / STRIP_COLS)
  const blink = Math.floor(a.t * 2) % 2 === 0
  for (const p of a.players) {
    const row = Math.floor(p.id / STRIP_COLS)
    const inRow = Math.min(STRIP_COLS, n - row * STRIP_COLS)
    const x = (SCREEN_W / inRow) * ((p.id % STRIP_COLS) + 0.5)
    const y = rows > 1 ? STRIP_Y + row * STRIP_ROW : STRIP_Y + STRIP_ROW / 2
    g.tag(p, x, y)
    let ready = null
    if (s.phase === 'write') ready = s.done[p.id]
    if (s.phase === 'vote') ready = s.vote[p.id] >= 0
    if (ready !== null && a.connected(p)) g.rect(x - 33, y - 3, 5, 5, ready ? 'green' : blink ? 'gray' : 'panel')
  }
}

// Téléphone : la scène à légender pendant l'écriture, le mème choisi pendant le vote (N11 : son image et son
// vote ne regardent que lui), une ligne de consigne dessous.
function phoneLine(g, line, color) {
  g.rect(0, SCENE_H, SCENE_W, 90 - SCENE_H, 'panel')
  g.text(line, 80, SCENE_H + 6, color, { align: 'center' })
}

// Robot : le rang de son choix dans le défilé, jamais son propre mème, différent d'un robot à l'autre.
function botTarget(s, i) {
  const steps = 1 + ((i * 3 + s.round) % Math.max(1, s.order.length - 1))
  let at = -1
  for (let k = 0; k < steps; k++) at = nextChoice(s, i, at, 1)
  return at
}

Arcadian.game({
  title: 'Fabrique à Mèmes',
  tagline: 'Légende une image absurde et fais rire tes amis pour gagner leurs votes',
  players: { min: 3, max: 8 },
  controls: 'lr+a',
  duration: 300,
  genre: 'libre',
  tags: ['memes', 'humour', 'ecriture', 'vote'],
  // NOTE 2026-11 : fiche de SPEC §18. L'écriture passe par le champ de saisie du téléphone (a.ask), pas par les
  // commandes : flèches et A ne servent qu'au vote, d'où ces deux légendes, qui redisent l'a.tell du vote.
  howto: {
    aim: 'Récolte le plus de votes avec tes légendes',
    pad: { lr: 'Choisir un mème', a: 'Voter' },
    tips: ['Fais court : un texte pour le haut, un pour le bas'],
  },
  music: 'fete',

  init(a) {
    const n = a.players.length
    const s = {
      round: 1, phase: 'write', phaseAt: 0, scenes: [], tops: [], bottoms: [], done: [], order: [], shown: -1,
      cursor: fill(n, 0), lastX: fill(n, 0), vote: [], votes: [], gained: [], best: -1, sfxFrame: 0, sfxCount: 0,
      capBase: a.randInt(0, CAPTIONS.length - 1),
    }
    newRound(s, a)
    return s
  },

  update(s, a) {
    if (s.phase === 'write') stepWrite(s, a)
    else if (s.phase === 'show') stepShow(s, a)
    else if (s.phase === 'vote') stepVote(s, a)
    else if (s.phase !== 'over') stepResults(s, a)
    a.intensity(s.phase === 'vote' ? 0.8 : s.phase === 'write' ? 0.4 : 0.6)
  },

  draw(s, g, a) {
    g.clear('bg')
    if (s.phase === 'write') drawWriting(s, g, a)
    else if (s.phase === 'show') {
      const at = Math.max(0, Math.min(s.shown, s.order.length - 1))
      drawMeme(g, BIG, s, s.order[at], a.t)
      badge(g, at + 1)
    } else if (s.phase === 'vote') {
      const at = Math.floor((a.t - s.phaseAt) / VOTE_CYCLE) % s.order.length
      drawMeme(g, BIG, s, s.order[at], a.t)
      badge(g, at + 1)
      g.rect(2, 100, 44, 11, 'black')
      g.text('VOTEZ !', 24, 102, 'yellow', { align: 'center' })
      bar(g, s, a, VOTE_SECONDS, BIG_Y)
    } else if (s.phase === 'win') drawWinner(s, g, a)
    else drawBoard(s, g, a)
    drawStrip(s, g, a)
  },

  phone(s, g, p, a) {
    g.clear('bg')
    const i = p.id
    const v = { x: 0, y: 0, k: 1, live: false }
    if (s.phase === 'write') {
      drawMeme(g, v, s, i, 0)
      const line = s.done[i] ? 'ENVOYE ! BRAVO' : s.tops[i] === '' ? 'ECRIS LE TEXTE DU HAUT' : 'ECRIS LE TEXTE DU BAS'
      phoneLine(g, line, s.done[i] ? 'green' : 'yellow')
    } else if (s.phase === 'vote') {
      const voted = s.vote[i] >= 0
      const at = voted ? s.order.indexOf(s.vote[i]) : s.cursor[i]
      drawMeme(g, v, s, s.order[at], 0)
      phoneLine(g, voted ? 'TU AS VOTE : MEME ' + (at + 1) : 'MEME ' + (at + 1) + '/' + s.order.length + ' - A = VOTER', voted ? 'green' : 'white')
      if (!voted) for (const d of [-1, 1]) g.poly([[80 + d * 72, SCENE_H + 4], [80 + d * 77, SCENE_H + 9], [80 + d * 72, SCENE_H + 14]], 'cyan')
    } else if (s.phase === 'show') {
      const mine = s.order[Math.max(0, s.shown)] === i
      g.text(mine ? "C'EST TON MEME !" : "REGARDE L'ECRAN !", 80, 36, mine ? 'yellow' : 'white', { align: 'center' })
      if (mine) g.text('CHUT...', 80, 50, 'gray', { align: 'center' })
    } else {
      const v2 = s.votes[i]
      g.text('TON MEME : ' + v2 + (v2 > 1 ? ' VOTES' : ' VOTE'), 80, 30, 'white', { align: 'center' })
      if (s.gained[i] > 0) g.text('+' + s.gained[i] + ' POINTS', 80, 48, 'yellow', { size: 2, align: 'center' })
    }
  },

  bot(s, p, a) {
    const i = p.id
    if (s.phase === 'write') {
      const pair = captionOf(s, i)
      return { text: s.tops[i] === '' ? pair[0] : pair[1] }
    }
    if (s.phase !== 'vote' || s.vote[i] >= 0 || a.t - s.phaseAt < BOT_VOTE_DELAY + i * BOT_VOTE_STAGGER) return { x: 0, a: false }
    const tick = a.frame % 2 === 0
    if (s.cursor[i] === botTarget(s, i)) return { x: 0, a: tick }
    return { x: tick ? 1 : 0, a: false }
  },
})
