/* Arcadian — étapes du tunnel de création du Studio (web/studio.html).
   Rôle : source unique des questions du Studio. Parcours (demande du propriétaire du 2026-11-29 : « moins de questions
     précises, plus de libre accès », pour ne pas brider le créateur) : une grande description libre du jeu (`vision`),
     puis trois questions facultatives, celles qui comptent pour le SDK (joueurs, écran à chacun ou non, rythme) ; tout
     le reste est en « Options avancées », repliées au récapitulatif, et l'IA décide de ce qu'on laisse, dans les règles
     du SDK. web/js/studio.js les affiche sans connaître leur contenu : ajouter une question, c'est ajouter une étape ici.
   Contrat : PROTOCOL.md §11.4 (forme d'une étape, identifiants des envies, champs du brief) ; docs/CREATION.md §6 (§6.1
     questions de début, §6.2 ramifications par envie, §6.3 personnalisations) ; bornes de SPEC.md §12 (M2), §14 (format,
     stages, duration) et §16 (style, music, images). Ajouts facultatifs à la forme de §11.4 : `short` (libellé du
     récapitulatif), `max`, `input` ({ placeholder, maxLength, multiline, rows }), `check(brief, value)` (message ou ''),
     `allowed(brief, option)` (option proposée ou non), `read(brief)` (réponse déjà réglée par l'envie), et un troisième
     argument à `apply` : le texte d'une option à saisie libre. Ajout facultatif à une option : `scene`, le schéma qui
     l'explique, sans texte (2026-11) : [question, identifiant] d'une scène de web/js/filter-art.js (les mêmes dessins que
     les boutons du catalogue), ['gauge', valeur, maximum, graduation] (une durée comme une longueur) ou ['stairs', n]
     (autant de marches que de niveaux), ces deux derniers tracés par studio.js.
   2026-11-29 : quatre ajouts facultatifs de plus. `advanced: true` : option avancée, hors du parcours, ouverte depuis le
     panneau replié du récapitulatif ; toujours appliquée au brief dans l'ordre du tableau, qui reste l'ordre des
     réglages (l'envie avant les questions qu'elle préremplit). `big: true` : grandes cartes illustrées (l'envie).
     `examples: [{ label, text }]` : puces d'inspiration d'une étape texte, qui ajoutent leur texte au champ. `empty` :
     ce que dit le récapitulatif d'une étape sans réponse, quand ce n'est pas « L'IA décide ».
   v1.7 (PROTOCOL.md §17, décision du propriétaire du 2026-11-28) : tout brief porte `render: 'flat'` ; plus d'étape
     « style » ni de « pixel art » pour les images (réservés aux jeux d'avant) ; format `match` et ses manches
     (`rounds: { wins, max }`) ; en fin de tunnel, `variants` (2 à 4 parmi turns, realtime, adventure, match), `bots` et
     `save` (booléens). Ajout facultatif à une étape `multi` : `none`, sous-titre de son bouton « Peu importe ».
   2026-11-30 (relecture du Studio) : une description faite des seules puces d'inspiration ne suffit pas, il y faut des
     mots du créateur au-delà de leur texte ; `linkIdeaOf`, exposé à studio.js, réduit l'idée d'un lien (?idea=) à une
     ligne visible de IDEA_MAX caractères. Contre-relecture du même jour : `summaryOf` et `linkIdeaOf` coupent entre deux
     graphèmes (`headOf`, comme le serveur), jamais au milieu d'un émoji ; une suite de U+200C et U+200D compte pour une
     seule marque (`oneJoiner`), même séparées par des blancs ; « Peu importe » met aussi la musique à null.
   v1.15 (2026-12-15, passe de théorie de la 2.12.1) : quatre options avancées neuves, barème (`bareme`, versé par l'IA
     dans `howto.points`, S7), persos (`cast`, SPEC §24), équipes (`sides`, §14) et crans de la coop (`difficulty`, Y11) ;
     manches du match réglables au salon (`rounds.option`, P8) ; l'aide « Écrans » dit qu'un écran à chacun exclut le
     joueur au clavier (§25). Le tempo du brief s'appelle `tempo`, jamais `pace`, qui est la rapidité d'un jeu (§9,
     J11) : aucune étape ne le règle aujourd'hui (décision D6, server/studio/prompt.js).
   Invariants : seule l'idée est requise ; la description la fournit (son début, `idea`), une envie aussi ; une étape
     jamais vue (valeur undefined) laisse le brief tel que l'envie l'a réglé, « Peu importe » ('') d'une question met le
     champ à null, à l'IA de choisir, sans que l'envie le remette (2026-11-30), et retire celui d'une autre étape ; aucun
     choix que le SDK ne sait pas tenir (la musique n'existe que si ArcadianKernel.MUSIC existe) ; aucun brief contraire à
     M2 ni aux bornes de durée de §14.
   Testé par : scripts/test-studio.js (identifiants des envies ; ce fichier lu dans vm : ordre du parcours, anciennes
     étapes en options avancées, brief d'une description seule, summaryOf égal à ideaOf du serveur) ; dans Edge, recette
     RC-10 de docs/RECETTES.md, pas 2 (description et puce, trois questions dont une sautée, options avancées ouvertes du
     récapitulatif) (NOTE 2026-12 : décision Q8, plus aucun navigateur automatisé). */
(function (root) {
  'use strict';

  const K = root.ArcadianKernel || null;
  const TX = root.ArcadianTaxonomy || null;
  const ANY = '';
  const IDEA_MIN = 10;
  /* `idea` est ce que le catalogue montre du jeu (600 caractères au plus côté serveur) : une phrase ou deux, comme
     l'ancienne étape « Raconte ton jeu en une phrase ». `vision` garde la description entière, bornée à 4 000. */
  const IDEA_MAX = 300;
  const VISION_MAX = 4000;
  /* Seule valeur de `render` (règle F17) ; sans elle, un jeu reste dans le rendu pixel, DEPRECATED 2026-11 pour un neuf. */
  const RENDER = 'flat';
  /* v1.15 : barème cité tel quel (LIMITS.bareme de server/studio/prompt.js) ; crans de la coop (SPEC Y11, DIFFICULTY du
     même fichier : quatre noms de 2 à 16 caractères). */
  const BAREME_MAX = 300;
  const CRANS = 4;
  const CRAN_MAX = 16;
  function cransOf(text) {
    return String(text || '').split(',').map(function (name) { return name.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  }
  function cransCheck(b, text) {
    const names = cransOf(text);
    if (!names.length) return '';
    if (names.length !== CRANS) return 'Donne exactement quatre noms, séparés par des virgules.';
    if (names.some(function (name) { return name.length < 2 || name.length > CRAN_MAX; })) return 'Chaque nom fait de 2 à ' + CRAN_MAX + ' caractères.';
    return new Set(names.map(function (name) { return name.toLowerCase(); })).size === CRANS ? '' : 'Quatre noms différents, un par cran.';
  }
  /* Pictogrammes 7 × 7 de l'étape « persos », mêmes clés que ceux des envies : deux personnages différents,
     ou un pion. */
  const ART_PERSO = {
    cast: ['p.....c', 'pp...cc', 'ppp.ccc', '.p...c.', 'ppp.ccc', '.p..ccc', 'p.p.c.c'],
    pion: ['.......', '..www..', '..www..', '...w...', '..www..', '.wwwww.', '.wwwww.'],
  };

  /* Les huit envies du propriétaire (2026-11-13). `gives` dit en petit le type de jeu ; `sets`, ce que l'envie règle par
     défaut (colonne « Réglé d'office » de CREATION.md §6.2) ; `asks`, les questions de début qu'elle rendait utiles :
     DEPRECATED 2026-11, plus lu depuis que ces questions sont des options avancées, toujours offertes (2026-11-29).
     `art` : pictogramme 7 × 7, une lettre par pixel, mêmes clés que les sprites du Studio. */
  const ENVIES = [
    { id: 'fou-rire', label: 'Fou rire', desc: 'On se bouscule, on se rate, on pleure de rire', gives: 'Party game en manche courte, chacun pour soi',
      sets: { format: 'round', goal: 'versus', mode: 'realtime' }, asks: ['joueurs', 'rythme', 'duree'],
      art: ['.yyyyy.', 'yyyyyyy', 'ykyyyky', 'yyyyyyy', 'ykkkkky', 'yykrkyy', '.yyyyy.'] },
    { id: 'soupcon', label: 'Soupçon entre amis', desc: 'Qui ment ? Chacun cache quelque chose', gives: 'Rôles secrets sur le téléphone, bluff et votes',
      sets: { secretScreen: true, mode: 'mixed' }, asks: ['joueurs', 'secret', 'rythme', 'duree'],
      art: ['.......', '.vvvvv.', 'vvwwwvv', 'vwwkwwv', 'vvwwwvv', '.vvvvv.', '.......'] },
    { id: 'adrenaline', label: 'Adrénaline', desc: 'Le cœur qui bat, les réflexes à fond', gives: 'Course ou aventure en temps réel qui défile',
      sets: { format: 'adventure', mode: 'realtime' }, asks: ['joueurs', 'format', 'duree'],
      art: ['...yy..', '..yy...', '.yy....', 'yyyyyy.', '...yy..', '..yy...', '.yy....'] },
    { id: 'fierte-ensemble', label: 'Fierté d’avoir réussi ensemble', desc: 'Tous unis, on gagne ou on perd ensemble', gives: 'Coopération contre le jeu, souvent un boss',
      sets: { goal: 'coop' }, asks: ['joueurs', 'format', 'duree'],
      art: ['y.yyy.y', 'yyyyyyy', '.yyyyy.', '..yyy..', '...y...', '..yyy..', '.yyyyy.'] },
    { id: 'retournement', label: 'Retournement final', desc: 'Rien n’est joué avant la dernière seconde', gives: 'Coups de théâtre, le dernier peut tout renverser',
      sets: {}, asks: ['but', 'joueurs', 'rythme', 'duree'],
      art: ['...c...', '..ccc..', '.c.c.c.', '...c...', '.p.p.p.', '..ppp..', '...p...'] },
    { id: 'emerveillement', label: 'Émerveillement', desc: 'Un monde à découvrir, des secrets partout', gives: 'Aventure à niveaux, à explorer',
      sets: { format: 'adventure' }, asks: ['joueurs', 'format', 'duree'],
      art: ['...w...', '...c...', '.c.c.c.', 'wcccccw', '.c.c.c.', '...c...', '...w...'] },
    { id: 'petite-trouille', label: 'Petite trouille', desc: 'Des frissons tout public, rien de gore', gives: 'Cache-cache, dangers annoncés, ambiance de nuit',
      sets: {}, asks: ['joueurs', 'rythme', 'duree'],
      art: ['.wwwww.', 'wwwwwww', 'wkwwwkw', 'wwwwwww', 'wwwwwww', 'wwwwwww', 'w.w.w.w'] },
    { id: 'calme', label: 'Calme concentré', desc: 'On réfléchit, on s’applique, sans stress', gives: 'Tour par tour, réflexion, mémoire',
      sets: { mode: 'turns' }, asks: ['joueurs', 'rythme', 'format', 'duree'],
      art: ['..bbb..', '.bb....', 'bb.....', 'bb.....', 'bb.....', '.bb....', '..bbb..'] },
  ];
  /* Réponse libre, ou aucune envie : toutes les questions de début, dans l'ordre (dernière ligne de CREATION.md §6.2).
     DEPRECATED 2026-11, comme `asks` : plus lu depuis le 2026-11-29. */
  const FREE_ASKS = ['but', 'joueurs', 'format', 'secret', 'rythme', 'duree'];
  const FREE_ART = ['.....pp', '....pp.', '...pp..', '..pp...', '.pp....', 'ww.....', 'w......'];
  const ENVIE_FREE_MAX = 200;

  function envieOf(b) { return ENVIES.find(function (e) { return e.id === b.envie; }) || null; }
  /* DEPRECATED 2026-11 : n'ouvre plus aucune question (2026-11-29) ; une question de début ne dépend plus de l'envie,
     elle est dans le parcours (joueurs, écran, rythme) ou en option avancée. Gardé jusqu'à l'accord de suppression. */
  function asked(id) {
    return function (b) { const e = envieOf(b); return (e ? e.asks : FREE_ASKS).indexOf(id) >= 0; };
  }

  /* ---------- Description libre (`vision`, 2026-11-29) ---------- */

  /* Paragraphes gardés (deux sauts de ligne au plus), blancs de fin de ligne retirés, 4 000 caractères au plus. */
  function visionOf(text) {
    return String(text || '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, VISION_MAX);
  }
  /* `idea` tirée de la description : son début, coupé à la fin d'une phrase, sinon d'un mot. Les puces et le titre qui
     les annonce (« Ce qui m'inspire : ») sont des listes, pas une phrase de catalogue : ils n'y entrent que s'il n'y a
     rien d'autre. */
  const BULLET = /^[ \t]*[-•*](?:[ \t]+|$)/;
  /* Début d'un texte, max unités UTF-16 au plus, coupé entre deux graphèmes, sinon entre deux points de code : jamais au
     milieu d'un émoji. NOTE 2026-11 (contre-relecture du 2026-11-30) : slice coupait « a » suivi de 200 émojis au
     milieu du 150e, et le serveur refusait ensuite le brief à chaque essai. Même découpe que headOf de
     server/studio/prompt.js ; un graphème plus long que la borne se coupe par points de code. */
  function headOf(text, max) {
    if (text.length <= max) return text;
    let end = 0;
    if (typeof Intl === 'object' && typeof Intl.Segmenter === 'function') {
      for (const part of new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(text)) {
        if (part.index + part.segment.length > max) break;
        end = part.index + part.segment.length;
      }
    }
    if (!end) {
      for (const char of text) {
        if (end + char.length > max) break;
        end += char.length;
      }
    }
    return text.slice(0, end);
  }
  function summaryOf(text) {
    const lines = String(text || '').split('\n');
    const prose = lines.filter(function (line, i) {
      return !BULLET.test(line) && !(/:\s*$/.test(line) && i + 1 < lines.length && BULLET.test(lines[i + 1]));
    });
    const flat = (prose.join(' ').trim() ? prose : lines).map(function (line) { return line.replace(BULLET, ''); })
      .join(' ').replace(/\s+/g, ' ').trim();
    if (flat.length <= IDEA_MAX) return flat;
    const head = headOf(flat, IDEA_MAX);
    const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '), head.lastIndexOf('… '));
    if (stop >= IDEA_MAX / 2) return head.slice(0, stop + 1);
    const space = head.lastIndexOf(' ');
    return (space > 0 ? head.slice(0, space) : head).replace(/[\s,;:]+$/, '') + '…';
  }
  /* Le placeholder montre la forme libre attendue : des paragraphes, et des inspirations en puces si l'on veut. */
  const VISION_PLACEHOLDER = 'Des pingouins se poussent hors d’une banquise qui fond un peu plus à chaque manche.\n\n'
    + 'Le dernier au sec gagne, mais ceux qui tombent reviennent en fantômes et peuvent encore pousser les autres.\n\n'
    + 'Ce qui m’inspire :\n- les combats de sumo entre amis\n- la glace qui craque sous les pieds';
  /* Puces d'inspiration, facultatives : chacune ajoute son paragraphe au champ, sans rien effacer. Des jeux originaux
     (SPEC.md K1), pour montrer qu'on peut tout dire d'un coup : l'univers, le but, les téléphones, l'ambiance. */
  const VISION_EXAMPLES = [
    { label: 'Course de lits', text: 'Une course de lits à roulettes dans les couloirs d’un hôpital en folie. Chaque joueur pilote son lit, attrape des bonbons turbo et bouscule les autres dans les virages. Le dernier arrivé fait la vaisselle de tout le service.' },
    { label: 'Marché aux potions', text: 'Un marché de nuit où chacun vend des potions, dont une seule est empoisonnée. Sur son téléphone, chaque marchand voit ce que contiennent ses fioles ; à l’écran, on marchande, on accuse, on vote. Le meilleur menteur repart les poches pleines.' },
    { label: 'Manoir dans le noir', text: 'Un cache-cache dans un manoir plongé dans le noir, éclairé par quelques lampes torches. Un joueur cherche, les autres se faufilent derrière les meubles jusqu’à la sortie. Des frissons et des fous rires, rien de gore.' },
    { label: 'Tous contre le volcan', text: 'Tous ensemble contre un volcan qui se réveille : on bâtit des digues, on sauve les villageois, on détourne la lave avant qu’elle n’atteigne le village. On gagne ou on perd ensemble, et chaque niveau monte d’un cran.' },
    { label: 'Mes inspirations, en puces', text: 'Ce qui m’inspire :\n- ' },
  ];
  /* Caractères qu'un modèle lit sans qu'ils se voient : contrôles (hors blancs), césure conditionnelle, marques de sens
     d'écriture et de largeur nulle, remplissages, sélecteurs de variante, étiquettes Unicode (U+E0000 à U+E007F).
     server/studio/prompt.js (INVISIBLE) reste juge ; ici, ils ne comptent pas comme des mots et ne passent pas par un
     lien. U+200C et U+200D restent : ils lient les émojis composés et certaines écritures. Écrits par numéros, car
     collés tels quels ils ne se verraient pas dans ce fichier. */
  const INVISIBLE = /[\u{0}-\u{8}\u{E}-\u{1F}\u{7F}-\u{9F}\u{AD}\u{34F}\u{61C}\u{115F}\u{1160}\u{17B4}\u{17B5}\u{180B}-\u{180F}\u{200B}\u{200E}\u{200F}\u{202A}-\u{202E}\u{2060}-\u{206F}\u{3164}\u{FE00}-\u{FE0F}\u{FEFF}\u{FFA0}\u{FFF9}-\u{FFFB}\u{1D173}-\u{1D17A}\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;
  /* Une suite de U+200C et U+200D devient une seule marque, comme dans stripInvisible du serveur (contre-relecture du
     2026-11-30 : des marques qui alternent écrivent un texte en binaire) : U+200D si elle en contient un, sinon U+200C.
     Une émoji composée n'en met jamais deux à la suite. NOTE 2026-11 (vérification des retouches du même jour) : des
     marques séparées par des blancs passaient encore ; la suite compte ces blancs, qui restent après la marque gardée. */
  const JOINER_RUN = /[\u{200C}\u{200D}](?:\s*[\u{200C}\u{200D}])+/gu;
  const JOINERS = /[\u{200C}\u{200D}]/gu;
  function oneJoiner(text) {
    return text.replace(JOINER_RUN, function (run) {
      return (run.indexOf('\u{200D}') >= 0 ? '\u{200D}' : '\u{200C}') + run.replace(JOINERS, '');
    });
  }
  /* Texte aplati pour compter des mots : sans marques de liste, sans invisibles, une espace entre deux mots. */
  function wordsOf(text) {
    return oneJoiner(String(text || '').replace(INVISIBLE, '')).split('\n').map(function (line) { return line.replace(BULLET, ''); })
      .join(' ').replace(/\s+/g, ' ').trim();
  }
  /* NOTE 2026-11 (relecture du 2026-11-30) : la puce « Mes inspirations, en puces » suffisait seule ; son texte, la ligne
     « Ce qui m'inspire : » et un tiret, passait le contrôle et devenait la phrase du catalogue. Ce qu'une puce ajoute
     n'est qu'une amorce : les mots du créateur sont ce qui reste sans les paragraphes qui ne sont qu'une puce, ou son
     début (la borne du champ peut la couper), et sans le texte d'une puce en tête d'un paragraphe qu'il a continué.
     Une puce retouchée en son milieu compte en entier : il l'a faite sienne. */
  const EXAMPLE_SEEDS = VISION_EXAMPLES.map(function (example) { return visionOf(example.text); });
  function ownWordsOf(vision) {
    return wordsOf(visionOf(vision).split('\n\n').map(function (paragraph) {
      for (const seed of EXAMPLE_SEEDS) {
        if (seed.startsWith(paragraph)) return '';
        if (paragraph.startsWith(seed)) return paragraph.slice(seed.length);
      }
      return paragraph;
    }).join('\n'));
  }
  /* Idée reçue par l'adresse (?idea=, formulaire de l'accueil borné à IDEA_MAX) : personne ne l'a vue s'écrire.
     NOTE 2026-11 (relecture du 2026-11-30) : un lien préremplissait jusqu'à 4 000 caractères, invisibles compris. Il n'en
     reste qu'une ligne visible de IDEA_MAX caractères au plus, que le créateur relit et change dans le champ. */
  function linkIdeaOf(text) {
    const flat = oneJoiner(String(text || '').replace(/[\u{85}\u{2028}\u{2029}]/gu, ' ').replace(INVISIBLE, '')).replace(/\s+/g, ' ').trim();
    /* Une coupe au milieu d'un émoji laisserait une moitié de caractère, affichée comme un losange (headOf). */
    return headOf(flat, IDEA_MAX).trim();
  }
  function valueOf(o) { return Object.prototype.hasOwnProperty.call(o, 'value') ? o.value : o.id; }
  function same(x, y) { return JSON.stringify(x) === JSON.stringify(y); }

  /* SPEC.md M2 : au tour par tour (ou en mixte), chaque joueur joue au moins deux fois par manche de 300 s au plus. */
  const TURNS_PER_PLAYER_MIN = 2;
  const ROUND_MAX = 300;
  function turnBased(b) { return b.mode === 'turns' || b.mode === 'mixed'; }
  function minDuration(b, players) {
    if (!turnBased(b) || !players) return 0;
    return TURNS_PER_PLAYER_MIN * players.max * (b.turnSeconds || 8);
  }
  /* Appelée après tout ce qui touche au rythme, au chrono, à l'effectif ou à la durée : un effectif devenu impossible
     est rendu à l'IA, une durée trop courte monte à la plus courte qui tient, ou est rendue à l'IA. */
  function fitTurns(b) {
    if (b.players && minDuration(b, b.players) > ROUND_MAX) delete b.players;
    if (!b.duration) return;
    const need = minDuration(b, b.players);
    if (b.duration >= need) return;
    const longer = DURATIONS.find(function (d) { return d.value >= need && durationFits(b, d); });
    if (longer) b.duration = longer.value; else delete b.duration;
  }

  /* SPEC.md §14 : 30 à 300 s pour une manche, 60 à 900 s en survie (l'aventure se règle en niveaux). */
  const DURATIONS = [
    { id: 'd60', value: 60, label: '1 min', desc: 'Une manche éclair', formats: ['round'] },
    { id: 'd120', value: 120, label: '2 min', desc: 'Le bon rythme pour enchaîner', formats: ['round', 'survival'] },
    { id: 'd180', value: 180, label: '3 min', desc: 'Le temps de se refaire', formats: ['round'] },
    { id: 'd300', value: 300, label: '5 min', desc: 'Une vraie partie', formats: ['round', 'survival'] },
    { id: 'd600', value: 600, label: '10 min', desc: 'Pour les plus endurants', formats: ['survival'] },
  ];
  function durationFits(b, d) {
    return d.formats.indexOf(b.format || 'round') >= 0 && d.value >= minDuration(b, b.players);
  }

  /* Question à choix unique qui remplit un champ du brief ; sa réponse proposée est celle que l'envie a réglée.
     NOTE 2026-11 (relecture du 2026-11-30) : « Peu importe » (ANY) laisse le champ à null au lieu de le retirer. Absent,
     le serveur le rendait à l'envie (withEnvie de server/studio/prompt.js : « Soupçon » remettait un écran à chacun
     derrière un « Peu importe ») ; null lui dit que le créateur l'a laissé à l'IA, comme le récapitulatif l'affiche. */
  function question(spec) {
    return Object.assign({ moment: 'debut', kind: 'choice' }, spec, {
      read: function (b) {
        const o = spec.options.find(function (x) { return same(valueOf(x), b[spec.field]); });
        return o ? o.id : ANY;
      },
      apply: function (b, id) {
        if (id === ANY) b[spec.field] = null;
        else if (id !== undefined) {
          const o = spec.options.find(function (x) { return x.id === id; });
          if (o && (!spec.allowed || spec.allowed(b, o))) b[spec.field] = valueOf(o); else delete b[spec.field];
        }
        if (spec.fit) fitTurns(b);
      },
    });
  }

  function ideaFrom(b) {
    if (b.envieLibre && b.envieLibre.length >= IDEA_MIN) return b.envieLibre;
    const e = envieOf(b);
    return e ? e.gives + ' : ' + e.desc.charAt(0).toLowerCase() + e.desc.slice(1) : '';
  }

  /* Ordre du tableau = ordre des réglages : l'envie d'abord (elle préremplit), puis la phrase du catalogue et la
     description, puis les questions. Le parcours affiché ne garde que les étapes sans `advanced` : description, joueurs,
     écran, rythme. NOTE 2026-11 : l'envie, l'idée en une phrase, le but, le format, le chrono, la durée, les manches et
     les niveaux étaient des questions de début ; ils sont devenus des options avancées le 2026-11-29, rien n'a disparu. */
  const START = [
    { id: 'envie', moment: 'debut', kind: 'choice', advanced: true, big: true, short: 'Envie', title: 'Qu’est-ce que vous voulez vivre ?',
      help: 'Choisis ce que ton salon doit ressentir : le Studio en déduit le type de jeu et préremplit les réponses. Facultatif.',
      options: ENVIES.map(function (e) { return { id: e.id, label: e.label, desc: e.desc, note: e.gives, art: e.art }; }).concat({
        id: 'libre', label: 'Autre chose', desc: 'Dis-le avec tes mots', note: 'L’IA part de tes mots', art: FREE_ART,
        input: { placeholder: 'Une course de lits d’hôpital où le dernier arrivé fait la vaisselle', maxLength: ENVIE_FREE_MAX } }),
      read: function (b) { return b.envie || (b.envieLibre ? 'libre' : ANY); },
      apply: function (b, id, text) {
        /* NOTE 2026-11 : décision du propriétaire du 2026-11-28, tout jeu né du tunnel est en dessin plat, sans 3D,
           avec sa propre direction artistique (PROTOCOL §17.1) : posé ici, la première étape du tableau, appliquée à
           tout brief, même repliée en option avancée depuis le 2026-11-29. */
        b.render = RENDER;
        const e = ENVIES.find(function (x) { return x.id === id; });
        if (e) { b.envie = e.id; Object.assign(b, e.sets); }
        const free = id === 'libre' ? String(text || '').trim().slice(0, ENVIE_FREE_MAX) : '';
        if (free) b.envieLibre = free;
      } },
    /* Avant le 2026-11-29, la seule description du jeu. Devenue facultative, elle remplace la phrase que le Studio tire
       de la description, pour qui veut choisir celle que montre le catalogue. */
    { id: 'idee', moment: 'debut', kind: 'text', advanced: true, short: 'Phrase du catalogue', title: 'Ton jeu en une phrase', empty: 'Le début de ta description',
      help: 'La phrase qui présentera ton jeu dans le catalogue. Laisse vide : le Studio prend le début de ta description.',
      input: { placeholder: 'Des pingouins se poussent hors d’un glaçon qui fond', maxLength: IDEA_MAX, multiline: true },
      check: function (b, text) {
        const idea = String(text || '').trim();
        return idea && idea.length < IDEA_MIN ? 'Décris ton idée en quelques mots de plus.' : '';
      },
      apply: function (b, text) { const idea = String(text || '').trim().slice(0, IDEA_MAX); if (idea) b.idea = idea; } },
    /* La première étape affichée, et la seule à remplir. NOTE 2026-11 : `vision` part telle quelle dans le brief ; sans
       phrase choisie, `idea` (seul champ obligatoire de PROTOCOL §10.5) est le début de la description, sinon l'envie. */
    { id: 'vision', moment: 'debut', kind: 'text', short: 'Description', title: 'Décris ton jeu',
      help: 'Raconte-le comme à des amis : ce que font les joueurs, le but, ce qui fait rire ou trembler, l’ambiance, la fin. Une phrase suffit, plusieurs paragraphes aussi. Cite si tu veux les jeux qui t’inspirent : l’IA en garde l’esprit, jamais les noms ni les personnages. Elle décide du reste, dans les règles du SDK.',
      input: { placeholder: VISION_PLACEHOLDER, maxLength: VISION_MAX, multiline: true, rows: 10 }, examples: VISION_EXAMPLES,
      check: function (b, text) {
        const vision = visionOf(text);
        if (!vision) return b.idea || ideaFrom(b) ? '' : 'Décris ton jeu en quelques mots : c’est la seule chose à remplir.';
        const own = ownWordsOf(vision);
        if (own.length >= IDEA_MIN) return '';
        /* Des puces sans assez de mots à soi : le dire, plutôt que « quelques mots de plus » devant un champ plein. */
        return own.length < wordsOf(vision).length ? 'Les puces ne font que t’inspirer : décris ton jeu avec tes mots, une phrase suffit.'
          : 'Décris ton jeu en quelques mots de plus.';
      },
      apply: function (b, text) {
        const vision = visionOf(text);
        if (vision) b.vision = vision;
        if (!b.idea) b.idea = vision ? summaryOf(vision) : ideaFrom(b);
      } },
    question({ id: 'but', field: 'goal', advanced: true, short: 'Ensemble ou contre', title: 'Les uns contre les autres, ou tous ensemble ?',
      help: 'Ensemble, on gagne ou on perd contre le jeu.', options: [
        { id: 'versus', label: 'Chacun pour soi', desc: 'Un classement, un vainqueur', scene: ['goal', 'versus'] },
        { id: 'coop', label: 'Tous ensemble', desc: 'Contre le jeu : victoire ou défaite commune', scene: ['goal', 'coop'] }] }),
    /* NOTE 2026-11 : la scène dessine exactement la fourchette du libellé (« 2-8 » : huit places, deux en vif) ; les
       tranches du catalogue (3-4, 5-8) faisaient lire « 2 à 8 » comme « 5 à 8 ». */
    question({ id: 'joueurs', field: 'players', short: 'Joueurs', title: 'Pour combien de joueurs ?', fit: true,
      help: 'Chaque joueur scanne le QR code et joue avec son téléphone. Facultatif : « Peu importe » laisse l’IA choisir d’après ta description.',
      allowed: function (b, o) { return minDuration(b, o.value) <= ROUND_MAX; }, options: [
        { id: 'small', label: '2 à 4 joueurs', desc: 'Entre amis, sur le canapé', value: { min: 2, max: 4 }, scene: ['players', '2-4'] },
        { id: 'party', label: '2 à 8 joueurs', desc: 'Une soirée, une grande tablée', value: { min: 2, max: 8 }, scene: ['players', '2-8'] },
        { id: 'crowd', label: 'Grande foule', desc: 'Un bar, une salle entière, en deux équipes', value: { min: 2, max: 2000, teams: 2 }, scene: ['players', 'foule'] }] }),
    question({ id: 'format', field: 'format', advanced: true, short: 'Format', title: 'Une manche, un match, une aventure, ou tenir le plus longtemps ?',
      help: 'Le match enchaîne les manches jusqu’au vainqueur ; l’aventure se finit niveau après niveau ; la survie garde le record du jeu.',
      options: [
        { id: 'round', label: 'Une manche courte', desc: 'De 1 à 5 minutes, puis la revanche', scene: ['format', 'round'] },
        /* v1.7 (PROTOCOL §17.3) : le noyau compte les manches et sacre le vainqueur du match. */
        { id: 'match', label: 'Un match en manches', desc: 'Des manches enchaînées jusqu’au vainqueur du match', scene: ['format', 'match'] },
        { id: 'adventure', label: 'Une aventure à finir', desc: 'Des niveaux à traverser jusqu’au dernier', scene: ['format', 'adventure'] },
        { id: 'survival', label: 'Tenir le plus longtemps', desc: 'La pression monte, le record attend', scene: ['format', 'survival'] }] }),
    /* NOTE 2026-11 : la question « écran partagé ou téléphones » du propriétaire (2026-11-29). Pour le SDK, c'est l'écran
       privé (SPEC §13, `secretScreen`) : le grand écran reste commun à tous (jamais d'écran coupé en vues, SPEC §15), et
       sans grand écran chaque téléphone le montre de lui-même (miroir, PROTOCOL §9.3), quel que soit le jeu. */
    question({ id: 'secret', field: 'secretScreen', short: 'Écrans', title: 'Tout sur le grand écran, ou un écran à chacun ?',
      /* NOTE 2026-12 (v1.15, K10) : le clavier d'un ordinateur sert de seconde manette (SPEC §25), sauf dans un jeu à
         écran privé, dont les secrets se verraient sur l'écran commun : le créateur le sait avant de choisir. */
      help: 'Le jeu s’affiche sur le grand écran, pour tous. Chaque téléphone peut aussi montrer ce que son joueur est seul à voir : ses cartes, un rôle secret, un indice. Avec des secrets sur les téléphones, personne ne joue au clavier de l’ordinateur : ses secrets se verraient à l’écran. Facultatif.',
      options: [
        { id: 'non', label: 'Le grand écran suffit', desc: 'Les téléphones servent de manettes, un clavier aussi', value: false, scene: ['phone', 'pad'] },
        { id: 'oui', label: 'Un écran à chacun', desc: 'Chaque téléphone montre ce que lui seul voit ; pas de joueur au clavier', value: true, scene: ['phone', 'secret'] }] }),
    question({ id: 'rythme', field: 'mode', short: 'Rythme', title: 'Tous en même temps, ou chacun son tour ?', fit: true,
      help: 'Au tour par tour, le SDK tient un chrono pour chaque coup. Facultatif : « Peu importe » laisse l’IA choisir.', options: [
        { id: 'realtime', label: 'En même temps', desc: 'Tout le monde joue à la fois', scene: ['mode', 'realtime'] },
        { id: 'turns', label: 'Chacun son tour', desc: 'Un coup chacun, avec un chrono', scene: ['mode', 'turns'] },
        { id: 'mixed', label: 'Un mélange des deux', desc: 'Chacun son tour, puis des phases tous ensemble', scene: ['mode', 'mixed'] }] }),
    question({ id: 'chrono', field: 'turnSeconds', advanced: true, short: 'Temps par coup', title: 'Combien de temps pour jouer un coup ?', fit: true,
      help: 'Quand le chrono tombe à zéro, c’est au tour du joueur suivant.', when: turnBased,
      options: [5, 8, 12, 20].map(function (s) {
        return { id: 's' + s, value: s, label: (TX && TX.turnLabel && TX.turnLabel(s)) || s + ' s par coup', desc: s < 8 ? 'Vite, vite !' : s > 12 ? 'Le temps de réfléchir' : 'Le bon tempo',
          scene: ['gauge', s, 20, 5] };
      }) }),
    question({ id: 'duree', field: 'duration', advanced: true, short: 'Durée', title: 'Combien de temps dure une partie ?', fit: true,
      help: 'Une manche se rejoue aussitôt ; en survie, le temps est la limite du record.', allowed: durationFits,
      /* Chaque durée est une longueur sur l'échelle de la plus longue, une graduation par minute. */
      options: DURATIONS.map(function (d) { return Object.assign({ scene: ['gauge', d.value, DURATIONS[DURATIONS.length - 1].value, 60] }, d); }),
      when: function (b) { return b.format !== 'adventure' && b.format !== 'match'; } }),
    /* PROTOCOL §17.3 : `rounds = { wins, max }`, wins de 1 à 9 et max de wins à 15. Un match se règle en manches
       gagnantes, comme une aventure en niveaux : sa durée totale (120 à 3 600 s) est laissée à l'IA. */
    /* NOTE 2026-12 (v1.15, T33) : depuis la v1.13, le chef de partie peut régler les manches au salon (`rounds.option`,
       SPEC P8) ; le tunnel ne proposait que 2, 3 ou 5 figées. `option: true` demande à l'IA une option de 1 à 5
       manches, 3 par défaut, et 9 manches jouées au plus pour les contenir. */
    question({ id: 'manches', field: 'rounds', advanced: true, short: 'Manches', title: 'En combien de manches gagnantes ?',
      help: 'Le premier qui gagne ce nombre de manches remporte le match ; le noyau compte les manches de chacun.',
      when: function (b) { return b.format === 'match'; }, options: [
        { id: 'reglable', value: { wins: 3, max: 9, option: true }, label: 'Au choix du chef', desc: 'De 1 à 5 manches gagnantes, réglées au salon ; 3 par défaut' },
        { id: 'w2', value: { wins: 2, max: 3 }, label: '2 manches gagnantes', desc: 'En trois manches au plus : vite joué' },
        { id: 'w3', value: { wins: 3, max: 5 }, label: '3 manches gagnantes', desc: 'En cinq manches au plus : le classique' },
        { id: 'w5', value: { wins: 5, max: 9 }, label: '5 manches gagnantes', desc: 'En neuf manches au plus : un vrai tournoi' }] }),
    question({ id: 'niveaux', field: 'stages', advanced: true, short: 'Niveaux', title: 'Combien de niveaux à traverser ?',
      help: 'Le premier apprend le geste, le dernier est le plus dur.', when: function (b) { return b.format === 'adventure'; },
      options: [
        { id: 'n3', value: 3, label: '3 niveaux', desc: 'Une aventure d’un quart d’heure au plus', scene: ['stairs', 3] },
        { id: 'n5', value: 5, label: '5 niveaux', desc: 'Le bon équilibre', scene: ['stairs', 5] },
        { id: 'n8', value: 8, label: '8 niveaux', desc: 'Pour une vraie soirée', scene: ['stairs', 8] },
        { id: 'n12', value: 12, label: '12 niveaux', desc: 'Le grand voyage', scene: ['stairs', 12] }] }),
    /* v1.15 (2026-12-15, passe de théorie de la 2.12.1) : quatre options avancées de plus, chacune ce qu'un jeu neuf
       déclare et qu'aucune question ne demandait. Le barème devient `howto.points` (SPEC S7, TC05). */
    { id: 'bareme', moment: 'debut', kind: 'text', advanced: true, short: 'Barème', title: 'Qu’est-ce qui rapporte des points ?',
      empty: 'L’IA le fixe, et la fiche le montre',
      help: 'Chaque façon de gagner ou de perdre des points, avec combien. Le jeu le montre sur sa fiche, au téléphone et en pause : un score qu’on ne sait pas gagner ne motive personne.',
      input: { placeholder: 'Pousser quelqu’un hors du ring : 5 points ; rester debout : 1 point par seconde ; tomber : moins 2', maxLength: BAREME_MAX, multiline: true },
      apply: setText('bareme', BAREME_MAX) },
    /* SPEC §24 (persos, `cast`) : chacun choisit son perso, puis sa couleur. Pas en mode foule, où une place est une
       équipe. Sans réponse, l'IA en donne un à chacun dès que le jeu montre des personnages (U7). */
    question({ id: 'persos', field: 'cast', advanced: true, short: 'Persos', title: 'Chacun choisit-il son personnage ?',
      help: 'Avant la partie, chacun choisit sur son téléphone son perso, puis sa couleur : de 4 à 8 personnages vraiment différents, purement pour le plaisir des yeux, les mêmes règles pour tous. L’IA donne un nom à chaque couleur.',
      when: function (b) { return !(b.players && b.players.teams); }, options: [
        { id: 'oui', value: true, label: 'Oui, chacun le sien', desc: 'Un perso et une couleur par joueur, jamais deux pareils', art: ART_PERSO.cast },
        { id: 'non', value: false, label: 'Non, des pions', desc: 'Chaque place garde sa couleur', art: ART_PERSO.pion }] }),
    /* SPEC §14 (`sides`, P10) : deux équipes égales, au choix du chef de partie ; seulement chacun pour soi, en manche ou
       en match, et jamais en mode foule. Un but ou un format laissé à l'IA ne l'empêche pas. */
    question({ id: 'camps', field: 'sides', advanced: true, short: 'Équipes', title: 'Peut-on aussi jouer en équipes ?',
      help: 'Le chef de partie choisit au salon : chacun pour soi, ou deux équipes égales, 2 contre 2 par exemple. Chacun choisit son équipe sur son téléphone.',
      when: function (b) {
        return !(b.players && b.players.teams) && b.goal !== 'coop' && b.format !== 'adventure' && b.format !== 'survival';
      }, options: [
        { id: 'oui', value: true, label: 'Oui, aussi en équipes', desc: 'Chacun pour soi ou deux équipes, au choix du chef' },
        { id: 'non', value: false, label: 'Chacun pour soi', desc: 'Pas d’équipes dans ce jeu' }] }),
    /* SPEC Y11 : un jeu tous ensemble offre une difficulté en quatre crans nommés, choisie avant la partie. Le créateur
       peut les nommer ; sinon l'IA les nomme. */
    { id: 'crans', moment: 'debut', kind: 'text', advanced: true, short: 'Difficulté', title: 'Les quatre crans de difficulté',
      empty: 'L’IA les nomme', when: function (b) { return b.goal === 'coop'; },
      help: 'Tous ensemble, on choisit la difficulté avant la partie, en quatre crans, du plus doux au plus dur. Donne-leur un nom, séparés par des virgules, sans te moquer de personne.',
      input: { placeholder: 'Balade, Aventure, Épreuve, Légende', maxLength: 4 * (CRAN_MAX + 2) },
      check: cransCheck,
      /* Seule une réponse que le serveur acceptera part au brief : il refuse le brief entier sinon (BriefError). */
      apply: function (b, text) { const names = cransOf(text); if (names.length && !cransCheck(b, text)) b.difficulty = names; } },
  ];

  /* ---------- Personnalisations de fin (CREATION.md §6.3) ---------- */

  /* Libellés des thèmes de SPEC.md §16, tant que taxonomy.js ne les porte pas. */
  const MUSIC_LABELS = { fete: 'Fête', arcade: 'Arcade', aventure: 'Aventure', tension: 'Tension', mystere: 'Mystère', course: 'Course',
    zen: 'Zen', epique: 'Épique', plage: 'Plage', nuit: 'Nuit', aucune: 'Sans musique' };
  function txLabel(kind, id, fallback) { const text = TX && TX.label && TX.label(kind, id); return text && text !== id ? text : fallback; }

  /* NOTE 2026-11 : plus d'étape « style » (décision du propriétaire du 2026-11-28) : un jeu en rendu plat a sa propre
     direction artistique et ne prend aucun des dix styles (règle F19), qui ne servent plus qu'aux jeux d'avant. */
  const MUSIC = K && Array.isArray(K.MUSIC) ? K.MUSIC : null;

  /* Modes d'un même jeu (PROTOCOL §17.2 : 2 à 4, le premier choisi est celui par défaut) : chacun se lit avec les
     libellés de taxonomy.js (rythme ou format) et s'illustre par la scène du catalogue. */
  const VARIANT_CHOICES = [
    { id: 'turns', kind: 'mode', desc: 'Chacun son coup, avec un chrono', fallback: 'Tour par tour' },
    { id: 'realtime', kind: 'mode', desc: 'Tout le monde joue à la fois', fallback: 'Temps réel' },
    { id: 'adventure', kind: 'format', desc: 'Des niveaux à traverser ensemble', fallback: 'Aventure' },
    { id: 'match', kind: 'format', desc: 'Des manches jusqu’au vainqueur', fallback: 'Match en manches' },
  ];
  const VARIANTS_MIN = 2;
  /* Pictogrammes 7 × 7 des étapes « robots » et « progression », mêmes clés que ceux des envies. */
  const ART = {
    robot: ['...y...', '.ccccc.', '.cwcwc.', '.ccccc.', '.ckkkc.', '.ccccc.', '.c...c.'],
    human: ['..ppp..', '..ppp..', '...p...', '.ppppp.', '...p...', '..p.p..', '.p...p.'],
    medal: ['.r...r.', '..r.r..', '...y...', '..yyy..', '.yyyyy.', '..yyy..', '...y...'],
    fresh: ['..www..', '.w...w.', 'w.....w', 'w..w..w', 'w.....w', '.w...w.', '..www..'],
  };
  /* SPEC.md §10.1 : mots-clés en minuscules sans accent, chiffres et tirets, 2 à 16 caractères, 5 au plus, sans doublon. */
  function tagsOf(text) {
    const words = String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[\s,;]+/)
      .map(function (w) { return w.replace(/[^a-z0-9-]/g, '').slice(0, 16).replace(/^-+|-+$/g, ''); })
      .filter(function (w) { return w.length >= 2; });
    return Array.from(new Set(words)).slice(0, 5);
  }
  function setText(field, max) {
    return function (b, text) { const value = String(text || '').trim().slice(0, max); if (value) b[field] = value; };
  }

  const END = [
    /* v1.7 (PROTOCOL §17.2) : un même jeu en plusieurs modes, choisis par l'organisateur au salon. Pas de foule : elle
       ne se joue pas à tours, et son salon n'a pas de choix de mode. */
    { id: 'modes', moment: 'fin', kind: 'multi', short: 'Modes', title: 'Plusieurs façons d’y jouer ?', max: 4,
      help: 'Choisis-en deux à quatre : l’organisateur choisira le mode au salon. Le premier choisi sera le mode par défaut.',
      none: 'Un seul mode', when: function (b) { return !(b.players && b.players.teams); },
      options: VARIANT_CHOICES.map(function (v) {
        return { id: v.id, label: txLabel(v.kind, v.id, v.fallback), desc: v.desc, scene: [v.kind, v.id] };
      }),
      check: function (b, ids) { return Array.isArray(ids) && ids.length === 1 ? 'Choisis au moins deux modes, ou aucun.' : ''; },
      apply: function (b, ids) { if (Array.isArray(ids) && ids.length >= VARIANTS_MIN) b.variants = ids.slice(0, 4); } },
    /* PROTOCOL §17.4 : au salon, chaque robot porte un niveau de 1 à 5 ; le jeu dit seulement s'il en accepte. */
    question({ id: 'robots', field: 'bots', moment: 'fin', short: 'Robots', title: 'Des robots pour compléter la partie ?',
      help: 'L’organisateur les ajoute au salon et règle leur niveau, de 1 à 5. Pratique pour jouer seul ou essayer ton jeu.',
      when: function (b) { return !(b.players && b.players.teams); }, options: [
        { id: 'oui', value: true, label: 'Oui, des robots', desc: 'Ils complètent la table, du plus doux au plus coriace', art: ART.robot },
        { id: 'non', value: false, label: 'Que des humains', desc: 'Chaque joueur avec son téléphone', art: ART.human }] }),
    /* PROTOCOL §17.5 : `save: true`, un petit objet par joueur connecté avec Google, propre à ce jeu ; équité (SPEC §21) :
       un statut, jamais un avantage en jeu. */
    question({ id: 'progression', field: 'save', moment: 'fin', short: 'Progression', title: 'Garder la progression de chaque joueur ?',
      help: 'Or gagné, grade, victoires : chacun les retrouve d’une partie à l’autre en se connectant avec Google. Un statut à montrer, jamais un avantage en jeu.',
      options: [
        { id: 'oui', value: true, label: 'Oui, on garde tout', desc: 'Chacun retrouve son or et son grade', art: ART.medal },
        { id: 'non', value: false, label: 'Non, on repart de zéro', desc: 'Chaque partie est neuve', art: ART.fresh }] }),
    { id: 'musique', moment: 'fin', kind: 'choice', short: 'Musique', title: 'Quelle musique ?',
      help: 'Le SDK la joue sur le grand écran et l’accélère dans les dernières secondes.', when: function () { return !!MUSIC; },
      options: (MUSIC || []).map(function (id) { return { id: id, label: txLabel('music', id, MUSIC_LABELS[id] || id), listen: id !== 'aucune' ? id : '' }; }),
      read: function (b) { return b.music || ANY; },
      /* NOTE 2026-11 (vérification des retouches du Studio, 2026-11-30) : « Peu importe » met la musique à null, comme
         une question (question()) ; retirée, le serveur citait à l'IA celle que l'envie propose (« Calme » : zen). */
      apply: function (b, id) {
        if (MUSIC && MUSIC.indexOf(id) >= 0) b.music = id;
        else if (id === ANY) b.music = null;
        else if (id !== undefined) delete b.music;
      } },
    /* PROTOCOL.md §11.3 et §11.4 : 8 images au plus, PNG converti par le navigateur, 200 Ko chacune, 256 × 256 d'origine ;
       nom au format de SPEC.md §16. NOTE 2026-11 : `use` (héros, logo…) n'est pas dans le contrat ; il guide l'IA, et le
       héros ou le logo passe en premier, car le gabarit de démonstration n'applique que la première image.
       NOTE 2026-11 : un jeu neuf est en rendu plat (décision du propriétaire du 2026-11-28) : plus de choix « pixel art »
       (64 × 64, palette de SPEC.md §7), réservé aux jeux d'avant ; `modes` dit à tunnel-images.js les seuls permis. */
    { id: 'images', moment: 'fin', kind: 'images', short: 'Images', title: 'Tes images à toi',
      help: 'Ton héros, le logo de ton bar, une photo de ton chat : jusqu’à huit images, gardées telles quelles et réduites ici même avant tout envoi.',
      max: 8, modes: ['original'], limits: { pixel: 64, original: 256, bytes: 200000 }, nameFormat: '^[a-z0-9-]{2,16}$',
      uses: [{ id: 'heros', label: 'Héros' }, { id: 'logo', label: 'Logo' }, { id: 'decor', label: 'Décor' },
        { id: 'ennemi', label: 'Ennemi' }, { id: 'objet', label: 'Objet' }],
      apply: function (b, list) {
        const ok = (list || []).filter(function (img) { return img && /^[a-z0-9-]{2,16}$/.test(img.name) && img.png; }).slice(0, 8);
        const first = function (img) { return img.use === 'heros' || img.use === 'logo' ? 0 : 1; };
        ok.sort(function (x, y) { return first(x) - first(y); });
        if (ok.length) b.images = ok.map(function (img) { return { name: img.name, mode: 'original', png: img.png, use: img.use }; });
      } },
    { id: 'melange', moment: 'fin', kind: 'games', short: 'Jeux mélangés', title: 'Mélanger des jeux',
      help: 'Choisis jusqu’à trois jeux dont tu aimes les idées : l’IA les combine, sans les copier.', max: 3,
      apply: function (b, slugs) { if (slugs && slugs.length) b.mix = slugs.slice(0, 3); } },
    { id: 'etiquettes', moment: 'fin', kind: 'multi', short: 'Étiquettes', title: 'Des étiquettes pour le catalogue ?',
      help: 'Jusqu’à trois, ou aucune : l’IA invente d’abord, elle étiquette ensuite.', max: 3,
      when: function () { return !!(TX && TX.genres && TX.genres.length); },
      options: TX && TX.genres ? TX.genres.map(function (g) { return { id: g.id, label: g.label, desc: g.desc || '', scene: ['genre', g.id] }; }) : [],
      apply: function (b, ids) { if (ids && ids.length) b.genres = ids.slice(0, 3); } },
    { id: 'motscles', moment: 'fin', kind: 'text', short: 'Mots-clés', title: 'Tes mots-clés',
      help: 'Cinq au plus, séparés par des virgules : on retrouvera ton jeu en les cherchant.',
      input: { placeholder: 'pingouins, glace, poussette', maxLength: 90 },
      apply: function (b, text) { const tags = tagsOf(text); if (tags.length) b.tags = tags; } },
    { id: 'regles', moment: 'fin', kind: 'text', short: 'Tes règles', title: 'Tes règles à toi',
      help: 'Une règle qui compte pour toi ? Écris-la comme tu l’expliquerais à tes amis.',
      input: { placeholder: 'Celui qui tombe à l’eau revient en fantôme et peut encore pousser les autres', maxLength: 600, multiline: true },
      apply: setText('rules', 600) },
    { id: 'texte', moment: 'fin', kind: 'text', short: 'Texte affiché', title: 'Un texte à afficher dans le jeu ?',
      help: 'Le nom de ton bar, de ta soirée : 24 caractères au plus. L’organisateur pourra le changer.',
      input: { placeholder: 'Chez Momo', maxLength: 24 }, apply: setText('customText', 24) },
    { id: 'nom', moment: 'fin', kind: 'text', short: 'Nom du jeu', title: 'Un nom pour ton jeu ?',
      help: 'Laisse vide : le Studio en trouvera un.', input: { placeholder: 'Banquise Party', maxLength: 24 },
      check: function (b, text) { const name = String(text || '').trim(); return name && name.length < 3 ? 'Le nom du jeu fait au moins 3 caractères.' : ''; },
      apply: setText('name', 24) },
  ];

  /* NOTE 2026-11 : toutes les personnalisations de fin sont des options avancées depuis le 2026-11-29 : modes, robots,
     progression, musique, images, jeux mélangés, étiquettes, mots-clés, règles, texte et nom restent offerts, repliés. */
  END.forEach(function (step) { step.advanced = true; });

  root.ArcadianTunnel = { steps: START.concat(END), tagsOf: tagsOf, summaryOf: summaryOf, linkIdeaOf: linkIdeaOf };
})(typeof globalThis !== 'undefined' ? globalThis : this);
