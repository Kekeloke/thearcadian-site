/* Arcadian — vocabulaire du catalogue : window.ArcadianTaxonomy.
   Rôle : source unique des libellés et pictogrammes des modes, genres, familles de manettes, dispositions, tranches de
     joueurs, usages du téléphone, formats, buts, styles, thèmes musicaux et envies du tunnel, pour tout le site (cartes,
     puces de filtre, fiche, Studio, accueil).
   Contrat : listes rangées dans l'ordre d'affichage, chaque entrée { id, label, hint? } ; label(kind, id) rend le libellé,
     icon(kind, id) le pictogramme en SVG (chaîne) ; kind vaut mode, genre, pad, layout, players, phone, format, goal,
     style, music ou envie (pluriel accepté). Identifiants des modes et genres identiques à ArcadianKernel.MODES et GENRES
     (SPEC.md §2), dispositions à SPEC.md §5 ; formats, buts, styles et thèmes à FORMATS, GOALS, STYLES et MUSIC
     (SPEC.md §14 et §16, PROTOCOL.md §11.1), envies à PROTOCOL.md §11.4 ; un style porte en plus `music`, son thème
     conseillé. Champs v1.4 d'un GameCard (PROTOCOL.md §11.3) : formatOf, goalOf, styleOf (valeur d'avant la v1.4 si
     absente : DEFAULTS), musicOf ('' si absente), stagesOf, formatLabel (« Aventure · 4 niveaux »), recordOf (survie
     seulement) et recordLabel (« Record : 1 250 »).
     Listes d'étiquettes (PROTOCOL.md §10.1) : genresOf(game) et tagsOf(game) rendent les étiquettes et mots-clés valides
     d'un GameCard (genres déduites de `genre` pour un ancien serveur), hasGenre(game, id) teste un rang quelconque,
     labels(kind, ids) rend les libellés d'une liste ; tagLabel(id) le libellé accentué d'un mot-clé (table TAG_LABELS,
     repli sur l'identifiant). Temps par tour : turnLabel(seconds) (« 8 s par coup ») et
     modeLabel(mode, seconds) (« Tour par tour · 8 s par coup »), seuls libellés du site pour cette valeur.
     v1.7 (PROTOCOL.md §17) : étiquette `plateau`, format `match` (roundsOf, « Match en manches · premier à 3 »), sorte
     `render` (« Dessin plat », renderOf), modes d'un même jeu : variantsOf(game) ([{ id, label, tagline? }], 2 à 4, sinon []) et
     variantsLabel(game) (« 3 modes »).
   Invariants : un identifiant inconnu rend '' et jamais une erreur ; aucune valeur venue de l'API n'entre dans un SVG,
     qui n'est composé que des constantes d'ici (on peut donc l'insérer en innerHTML) ; objets gelés.
   Testé par : scripts/test-shots.js (vocabulaire du site comparé aux listes du noyau). */
(function (root) {
  'use strict';

  const modes = [
    { id: 'realtime', label: 'Temps réel', hint: 'Tout le monde joue en même temps' },
    { id: 'turns', label: 'Tour par tour', hint: 'Chacun son tour, avec un chrono' },
    { id: 'mixed', label: 'Mixte', hint: 'Chacun son tour, avec des moments tous ensemble' },
  ];
  /* NOTE 2026-11 : des étiquettes, jamais des cases (PROTOCOL.md §10.1). Un jeu en porte une à trois ; « libre » sert
     au jeu qu'aucune autre ne décrit bien, et l'ordre de cette liste n'est que celui des puces de filtre. */
  const genres = [
    { id: 'arene', label: 'Arène', hint: 'Affrontement dans une arène' },
    { id: 'course', label: 'Course', hint: 'Le premier arrivé gagne' },
    { id: 'reflexe', label: 'Réflexe', hint: 'Le plus rapide gagne' },
    { id: 'sport', label: 'Sport', hint: 'Balle, but et arbitre' },
    { id: 'strategie', label: 'Stratégie', hint: 'Réfléchir avant de jouer' },
    { id: 'memoire', label: 'Mémoire', hint: 'Retenir pour retrouver' },
    { id: 'hasard', label: 'Hasard', hint: 'La chance a son mot à dire' },
    { id: 'bluff', label: 'Bluff', hint: 'Cacher son jeu, deviner celui des autres' },
    { id: 'cooperation', label: 'Coopération', hint: 'Un seul résultat pour toute l’équipe' },
    { id: 'libre', label: 'Libre', hint: 'Une idée qui ne rentre dans aucune case' },
    // v1.7 (PROTOCOL §17.6) : onzième étiquette, venue avec la réécriture du jeu de plateau du propriétaire.
    { id: 'plateau', label: 'Plateau', hint: 'Jeu de plateau, tactique au tour par tour' },
  ];
  /* Bornes d'une liste d'étiquettes et format d'un mot-clé, recopiés de PROTOCOL.md §10.1 (refus A4 du validateur). */
  const MAX_GENRES = 3;
  const MAX_TAGS = 5;
  const TAG_FORMAT = /^[a-z0-9-]{2,16}$/;
  /* Familles de manettes = premier mot de `controls` ; `layouts` liste les dispositions de SPEC.md §5 qu'elles couvrent.
     NOTE 2026-11 : une seule forme par manette, partout (filtres, cartes, fiche, Studio, accueil) : la relecture du site
     avait trouvé « Quatre boutons », « 4 boutons de couleur », « Un bouton » et « Un seul bouton » pour deux manettes. */
  const pads = [
    { id: 'dpad', label: 'Croix', layouts: ['dpad', 'dpad+a', 'dpad+ab'] },
    { id: 'stick', label: 'Joystick', layouts: ['stick', 'stick+a', 'stick+ab'] },
    { id: 'lr', label: 'Gauche-droite', layouts: ['lr', 'lr+a'] },
    { id: 'tap', label: 'Un bouton', layouts: ['tap'] },
    // v1.6 (PROTOCOL §16.3) : deux gros boutons côte à côte, entre « Un bouton » et « Quatre boutons » dans les filtres.
    { id: 'ab', label: 'Deux boutons', layouts: ['ab'] },
    { id: 'abcd', label: 'Quatre boutons', layouts: ['abcd'] },
  ];
  /* Les onze dispositions de SPEC.md §5, dans l'ordre de CONTROLS du noyau (ab, venue en v1.6, en dernier) ;
     l'identifiant est la valeur exacte de `controls`. Leur nom est celui de la famille, suivi des boutons ajoutés :
     il ne peut pas diverger de la puce de filtre. */
  const EXTRA_BUTTONS = { '': '', a: ' + 1 bouton', ab: ' + 2 boutons' };
  const layouts = ['dpad', 'dpad+a', 'dpad+ab', 'stick', 'stick+a', 'stick+ab', 'lr', 'lr+a', 'tap', 'abcd', 'ab'].map(function (id) {
    const parts = id.split('+');
    const family = pads.filter(function (pad) { return pad.id === parts[0]; })[0];
    return { id: id, label: family.label + EXTRA_BUTTONS[parts[1] || ''], pad: parts[0] };
  });
  /* Tranches du catalogue : un jeu y entre si l'effectif qu'il accepte croise la tranche ; « foule » = mode foule (SPEC.md §4). */
  const players = [
    { id: '2', label: '2', hint: 'Deux joueurs', min: 2, max: 2 },
    { id: '3-4', label: '3-4', hint: 'Trois ou quatre joueurs', min: 3, max: 4 },
    { id: '5-8', label: '5-8', hint: 'Cinq à huit joueurs', min: 5, max: 8 },
    { id: 'foule', label: 'Foule', hint: 'Toute la salle, en équipes', crowd: true },
  ];
  /* Ce que montre le téléphone en plus des commandes (SPEC.md §13) ; `secret` = GameCard.phoneScreen vrai. */
  const phones = [
    { id: 'pad', label: 'Manette seule', hint: 'Le téléphone sert de manette' },
    { id: 'secret', label: 'Écran secret', hint: 'Ton téléphone te montre ce que toi seul dois voir' },
  ];
  /* Formats et buts (SPEC.md §14), identifiants égaux à ArcadianKernel.FORMATS et GOALS. NOTE 2026-11 : un GameCard d'un
     ancien serveur ne les porte pas ; il se lit comme la manche courte, chacun pour soi (DEFAULTS, plus bas). */
  const formats = [
    { id: 'round', label: 'Manche', hint: 'Une manche courte, et la revanche aussitôt' },
    { id: 'adventure', label: 'Aventure', hint: 'Des niveaux à enchaîner : on finit le jeu' },
    { id: 'survival', label: 'Survie', hint: 'Tenir le plus longtemps possible' },
    // v1.7 (PROTOCOL §17.3) : le noyau enchaîne les manches jusqu'à ce qu'un joueur en gagne assez.
    { id: 'match', label: 'Match en manches', hint: 'Des manches enchaînées jusqu’au vainqueur du match' },
  ];
  /* Rendu d'un jeu (PROTOCOL §17.1). NOTE 2026-11 : décision du propriétaire du 2026-11-28, tout nouveau jeu est en
     dessin plat, avec sa propre direction artistique ; « pixel » n'est que le libellé des jeux d'avant la v1.7, qui ne
     déclarent rien (def.render ne vaut que 'flat'). */
  const renders = [
    { id: 'flat', label: 'Dessin plat', hint: 'Formes lisses, sans 3D : chaque jeu a son propre style' },
    { id: 'pixel', label: 'Pixel art', hint: 'Le rendu en gros pixels des jeux d’avant' },
  ];
  const goals = [
    { id: 'versus', label: 'Chacun pour soi', hint: 'Un classement à la fin' },
    { id: 'coop', label: 'Ensemble', hint: 'Tous contre le jeu, le plus loin possible' },
  ];
  /* Les dix styles de SPEC.md §16, dans l'ordre d'ArcadianKernel.STYLES ; `music` recopie son thème conseillé, qui fait
     foi (NOTE 2026-11 : il diffère de docs/CREATION.md §3 pour console, craie, desert et papier). Les couleurs vivent
     dans ArcadianKernel.STYLES : le site ne montre que le nom et l'esprit. */
  const styles = [
    { id: 'neon', label: 'Néon arcade', hint: 'Rose et cyan sur nuit noire, halos', music: 'arcade' },
    { id: 'console', label: 'Console 8 bits', hint: 'Quatre verts de console de poche', music: 'arcade' },
    { id: 'pastel', label: 'Bonbon pastel', hint: 'Rose dragée, menthe et vanille', music: 'fete' },
    { id: 'craie', label: 'Tableau à la craie', hint: 'Couleurs craie sur ardoise', music: 'mystere' },
    { id: 'synthwave', label: 'Synthwave', hint: 'Soleil rayé violet et orange', music: 'nuit' },
    { id: 'glace', label: 'Givre polaire', hint: 'Bleus glacier, neige et aurore', music: 'mystere' },
    { id: 'jungle', label: 'Jungle tropicale', hint: 'Verts profonds, fleurs vives, lucioles', music: 'aventure' },
    { id: 'cosmos', label: 'Cosmos', hint: 'Bleu nuit, nébuleuses et étoiles', music: 'epique' },
    { id: 'desert', label: 'Désert', hint: 'Sable, ocre et ciel turquoise', music: 'aventure' },
    { id: 'papier', label: 'Papier découpé', hint: 'Kraft et couleurs crayon', music: 'zen' },
  ];
  /* Thèmes joués par le SDK (SPEC.md §16), identifiants égaux à ArcadianKernel.MUSIC ; « aucune » laisse les bruitages. */
  const musics = [
    { id: 'fete', label: 'Fête', hint: 'Ça danse et ça rit' },
    { id: 'arcade', label: 'Arcade', hint: 'Les boucles d’une borne d’arcade' },
    { id: 'aventure', label: 'Aventure', hint: 'En route vers le prochain niveau' },
    { id: 'tension', label: 'Tension', hint: 'Le cœur bat plus vite' },
    { id: 'mystere', label: 'Mystère', hint: 'Des notes suspendues, rien n’est sûr' },
    { id: 'course', label: 'Course', hint: 'Un tempo qui file' },
    { id: 'zen', label: 'Zen', hint: 'Doux et posé' },
    { id: 'epique', label: 'Épique', hint: 'Cuivres et tambours du grand combat' },
    { id: 'plage', label: 'Plage', hint: 'Soleil et ukulélé' },
    { id: 'nuit', label: 'Nuit', hint: 'Basse feutrée de fin de soirée' },
    { id: 'aucune', label: 'Sans musique', hint: 'Seulement les bruitages du jeu' },
  ];
  /* Envies du tunnel de création (PROTOCOL.md §11.4, choix du propriétaire le 2026-11-13) : ce que le groupe doit
     ressentir, première question du Studio ; ce que chacune règle est dans docs/CREATION.md §6.2. */
  const envies = [
    { id: 'fou-rire', label: 'Fou rire', hint: 'On se chambre et on pleure de rire' },
    { id: 'soupcon', label: 'Soupçon entre amis', hint: 'Qui ment ? Tout le monde se regarde' },
    { id: 'adrenaline', label: 'Adrénaline', hint: 'Ça va vite, le cœur s’emballe' },
    { id: 'fierte-ensemble', label: 'Fierté ensemble', hint: 'On a réussi, et tous ensemble' },
    { id: 'retournement', label: 'Retournement final', hint: 'Rien n’est joué avant la dernière seconde' },
    { id: 'emerveillement', label: 'Émerveillement', hint: 'Un monde à découvrir, des secrets partout' },
    { id: 'petite-trouille', label: 'Petite trouille', hint: 'Un frisson tout public, rien de méchant' },
    { id: 'calme', label: 'Calme concentré', hint: 'On réfléchit, on vise juste' },
  ];
  /* Lecture d'un GameCard qui ne dit rien (ancien serveur, jeu de la v2.2.1) : comportement d'avant la v1.4 du SDK. */
  const DEFAULTS = { format: 'round', goal: 'versus', style: 'neon' };

  const LISTS = {
    mode: modes, genre: genres, pad: pads, layout: layouts, players: players, phone: phones,
    format: formats, goal: goals, style: styles, music: musics, envie: envies, render: renders,
  };

  /* ---------- Pictogrammes : constantes seulement ---------- */
  const STROKE = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"';
  /* Téléphone tenu à l'horizontale, vu en tout petit : seule la commande principale de la famille y figure. */
  const PHONE_OUTLINE = '<rect x="1" y="1" width="34" height="20" rx="4" fill="none" stroke="currentColor" stroke-width="1.5"/>';
  const PAD_GLYPHS = {
    dpad: '<path fill="currentColor" d="M16 4h4v5h5v4h-5v5h-4v-5h-5V9h5z"/>',
    stick: '<circle cx="18" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="20" cy="9.5" r="2.8" fill="currentColor"/>',
    lr: '<path fill="currentColor" d="M8 11l6-5v10zM28 11l-6-5v10z"/>',
    tap: '<circle cx="18" cy="11" r="6" fill="currentColor"/>',
    ab: '<g fill="currentColor"><circle cx="12" cy="11" r="4.6"/><circle cx="24" cy="11" r="4.6"/></g>',
    abcd: '<g fill="currentColor"><circle cx="14" cy="7.5" r="2.6"/><circle cx="22" cy="7.5" r="2.6"/>' +
      '<circle cx="14" cy="14.5" r="2.6"/><circle cx="22" cy="14.5" r="2.6"/></g>',
  };
  const PERSON = '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/>';
  const SHAPES = {
    mode: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      realtime: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
      turns: '<path d="M6 3h12M6 21h12M8 3c0 6 8 6 8 9s-8 3-8 9M16 3c0 6-8 6-8 9s8 3 8 9"/>',
      /* Deux flèches qui se croisent : les tours et les moments tous ensemble se mélangent. */
      mixed: '<path d="M3 7h4l10 10h4M3 17h4l10-10h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
    } },
    genre: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      arene: '<path d="M4 4l11 11M13 17l4-4M15 15l5 5M20 4L9 15M7 13l4 4M9 15l-5 5"/>',
      course: '<path d="M5 21V3M5 4h14v9H5M12 4v9M5 8.5h14"/>',
      reflexe: '<path d="M13 3L6 13h5l-1 8 7-10h-5z"/>',
      sport: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-3.5 4-3.5 14 0 18M12 3c3.5 4 3.5 14 0 18"/>',
      strategie: '<circle cx="12" cy="7" r="3"/><path d="M9 12h6M10 12l-2 7M14 12l2 7M6 20h12"/>',
      memoire: '<path d="M4 7h10v13H4zM9 4h11v13h-6"/>',
      hasard: '<path d="M4 4h16v16H4z"/><path stroke-width="3" d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01"/>',
      bluff: '<path d="M4 5h16v6c0 5-3.5 9-8 9s-8-4-8-9z"/><path d="M7.5 10h3M13.5 10h3M9 15c2 1.5 4 1.5 6 0"/>',
      cooperation: '<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>',
      /* Astérisque : le joker, n'importe quelle idée. */
      libre: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
      /* Plateau de trois cases sur trois, un pion au centre. */
      plateau: '<path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18"/><circle cx="12" cy="12" r="1.5"/>',
    } },
    pad: { box: '0 0 36 22', attrs: '', prefix: PHONE_OUTLINE, glyphs: PAD_GLYPHS },
    phone: { box: '0 0 36 22', attrs: '', prefix: PHONE_OUTLINE, glyphs: {
      /* Deux boutons côte à côte : « Manette seule » ne doit pas se confondre avec la croix de la rangée Manette. */
      pad: '<g fill="currentColor"><circle cx="12.5" cy="11" r="3.4"/><circle cx="23.5" cy="11" r="3.4"/></g>',
      secret: '<path fill="none" stroke="currentColor" stroke-width="1.5" d="M9 11c4-5.5 14-5.5 18 0-4 5.5-14 5.5-18 0z"/>' +
        '<circle cx="18" cy="11" r="2.6" fill="currentColor"/>',
    } },
    players: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      '2': PERSON, '3-4': PERSON, '5-8': PERSON,
      foule: '<circle cx="12" cy="7" r="3"/><circle cx="5" cy="10" r="2"/><circle cx="19" cy="10" r="2"/>' +
        '<path d="M6 20c0-3.5 2.5-6 6-6s6 2.5 6 6M1 18c0-2.5 1.5-4 4-4M23 18c0-2.5-1.5-4-4-4"/>',
    } },
    format: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      /* Chronomètre : une manche tient dans un temps court. */
      round: '<circle cx="12" cy="13" r="8"/><path d="M12 13V9M10 2h4M12 2v3"/>',
      /* Marches vers un drapeau : des niveaux, puis l'arrivée. */
      adventure: '<path d="M3 21h5v-5h5v-5h5V7M18 7V2l4 1.5L18 5"/>',
      survival: '<path d="M12 20s-8-5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>',
      /* Couronne du vainqueur au-dessus de trois manches : celles du bandeau du noyau (PROTOCOL §17.3). */
      match: '<path d="M6 12L7 4l3 3 2-4 2 4 3-3 1 8z"/><circle cx="6" cy="18" r="2"/><circle cx="12" cy="18" r="2"/>' +
        '<circle cx="18" cy="18" r="2"/>',
    } },
    render: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      /* Un disque et une goutte, lisses : le dessin plat. */
      flat: '<circle cx="8.5" cy="9" r="5"/><path d="M16 11c3 3.5 4 5.5 4 7a4 4 0 0 1-8 0c0-1.5 1-3.5 4-7z"/>',
      /* Un disque en marches d'escalier : le gros pixel. */
      pixel: '<path d="M9 3h6v3h3v3h3v6h-3v3h-3v3H9v-3H6v-3H3V9h3V6h3z"/>',
    } },
    goal: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      versus: '<path d="M3 21v-7h6v7M9 21V9h6v12M15 21v-5h6v5M2 21h20"/>',
      coop: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/>' +
        '<path d="M2 20c0-3.5 2.5-6 6-6s6 2.5 6 6M10 20c0-3.5 2.5-6 6-6s6 2.5 6 6"/>',
    } },
    style: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      neon: '<circle cx="12" cy="5" r="2"/><path d="M2 20h20M5 15h14M12 11v9M8 11h8M8 11l-6 9M16 11l6 9"/>',
      console: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M9 5h6v6H9zM8.5 16h3M10 14.5v3M15.5 16h.01"/>',
      pastel: '<circle cx="12" cy="12" r="4"/><path d="M8.5 10L3 7v10l5.5-3M15.5 10L21 7v10l-5.5-3"/>',
      craie: '<path d="M3 4h18v12H3zM6 21h12M7 12c2-3 3 1 5-2s3 1 5-2"/>',
      synthwave: '<path d="M5 14a7 7 0 0 1 14 0M2 14h20M6 11h12M8 8h8M4 18h16M7 21h10"/>',
      glace: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
      jungle: '<path d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16zM4 20l9-9"/>',
      cosmos: '<circle cx="12" cy="12" r="5"/><ellipse cx="12" cy="12" rx="10.5" ry="3.5" transform="rotate(-20 12 12)"/>',
      desert: '<path d="M10 21V5a2 2 0 0 1 4 0v16M10 13H7a2 2 0 0 1-2-2V8M14 11h3a2 2 0 0 0 2-2V6M3 21h18"/>',
      papier: '<path d="M4 4h11l5 5v11H4zM15 4v5h5"/>',
    } },
    music: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      fete: '<path d="M3 21l5-13 8 8zM14 3v3M19 5l-2 2M21 10h-3M11 6l1 1"/>',
      arcade: '<path d="M5 17h14v4H5zM12 17V9"/><circle cx="12" cy="6" r="3"/>',
      aventure: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
      tension: '<path d="M12 3l10 18H2zM12 10v5M12 18h.01"/>',
      mystere: '<path d="M8.5 8.5a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.3-1.5 2.3V15M12 19h.01"/>',
      course: '<path d="M3 17a9 9 0 0 1 18 0M12 17l4-6M3 17h3M18 17h3"/>',
      zen: '<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0"/>',
      epique: '<path d="M3 18L5 7l4.5 4L12 5l2.5 6L19 7l2 11z"/>',
      plage: '<circle cx="12" cy="9" r="4"/><path d="M3 19c3-2 6 2 9 0s6 2 9 0M12 1v1M3 9h1M20 9h1M5.5 3.5l.7.7M18.5 3.5l-.7.7"/>',
      nuit: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
      /* Note barrée : il reste les bruitages, pas de thème. */
      aucune: '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/><path d="M3 3l18 18"/>',
    } },
    envie: { box: '0 0 24 24', attrs: STROKE, glyphs: {
      'fou-rire': '<circle cx="12" cy="12" r="9"/><path d="M7 9l2 1-2 1M17 9l-2 1 2 1M7.5 14h9a4.5 4.5 0 0 1-9 0z"/>',
      soupcon: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L21 21"/>',
      adrenaline: '<path d="M12 21c-4 0-6-3-6-6 0-4 4-6 4-11 3 2 7 6 7 11 0 3-2 6-5 6z"/>',
      'fierte-ensemble': '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1.5 4.5 3 4.5M17 6h3c0 3-1.5 4.5-3 4.5M12 14v4M8 21h8"/>',
      retournement: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/>',
      emerveillement: '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>',
      'petite-trouille': '<path d="M5 21V10a7 7 0 0 1 14 0v11l-2.3-2-2.3 2-2.4-2-2.4 2-2.3-2zM9.5 10h.01M14.5 10h.01"/>',
      /* Cible : on vise juste, sans se presser. */
      calme: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12h.01"/>',
    } },
  };

  /* « genres » vaut « genre » : chaque page peut écrire le genre comme il lui vient. */
  function kindOf(kind) {
    const name = String(kind || '');
    if (LISTS[name]) return name;
    if (name === 'controls') return 'layout';
    return LISTS[name.replace(/s$/, '')] ? name.replace(/s$/, '') : '';
  }

  function find(kind, id) {
    const list = LISTS[kindOf(kind)] || [];
    for (const entry of list) if (entry.id === String(id)) return entry;
    return null;
  }

  function label(kind, id) {
    const entry = find(kind, id);
    return entry ? entry.label : '';
  }

  function hint(kind, id) {
    const entry = find(kind, id);
    return (entry && entry.hint) || '';
  }

  /* Une disposition prend le pictogramme de sa famille de manettes. */
  function icon(kind, id) {
    let name = kindOf(kind);
    let key = String(id);
    if (name === 'layout') {
      const entry = find('layout', key);
      if (!entry) return '';
      name = 'pad';
      key = entry.pad;
    }
    const shape = SHAPES[name];
    const glyph = shape && Object.prototype.hasOwnProperty.call(shape.glyphs, key) ? shape.glyphs[key] : '';
    if (!glyph) return '';
    return '<svg class="icon icon--' + name + '" viewBox="' + shape.box + '" ' + shape.attrs +
      ' aria-hidden="true" focusable="false">' + (shape.prefix || '') + glyph + '</svg>';
  }

  /* Famille de manettes d'une valeur de `controls` (« dpad+ab » → « dpad ») ; null si elle n'est pas dans SPEC.md §5. */
  function padOf(controls) {
    const entry = find('layout', controls);
    return entry ? entry.pad : null;
  }

  /* Un GameCard.players entre-t-il dans une tranche ? « foule » ne prend que le mode foule, qui reste jouable à peu. */
  function fitsPlayers(gamePlayers, range) {
    const slice = find('players', range);
    if (!slice || !gamePlayers) return false;
    if (slice.crowd) return Boolean(gamePlayers.teams);
    return gamePlayers.min <= slice.max && gamePlayers.max >= slice.min;
  }

  /* Usage du téléphone d'un GameCard : « secret » si le jeu dessine un écran privé (PROTOCOL.md §9.2). */
  function phoneOf(game) {
    return game && game.phoneScreen === true ? 'secret' : 'pad';
  }

  /* Étiquettes connues d'un GameCard, dans son ordre, sans doublon, trois au plus. Un ancien serveur ne rend que
     `genre` (chaîne) : on la reprend seule. Une étiquette inconnue est écartée plutôt qu'affichée vide. */
  function genresOf(game) {
    if (!game) return [];
    const raw = Array.isArray(game.genres) && game.genres.length ? game.genres : [].concat(game.genre || []);
    const out = [];
    for (const id of raw) {
      const key = String(id);
      if (find('genre', key) && out.indexOf(key) < 0 && out.length < MAX_GENRES) out.push(key);
    }
    return out;
  }

  /* Mots-clés d'un GameCard au format de PROTOCOL.md §10.1, cinq au plus ; [] si absents (ancien serveur). */
  function tagsOf(game) {
    const raw = game && Array.isArray(game.tags) ? game.tags : [];
    const out = [];
    for (const tag of raw) {
      const key = String(tag);
      if (TAG_FORMAT.test(key) && out.indexOf(key) < 0 && out.length < MAX_TAGS) out.push(key);
    }
    return out;
  }

  /* NOTE 2026-11 : un mot-clé est un identifiant sans accent ([a-z0-9-], SPEC §2) ; affiché tel quel, la fiche montrait
     « petanque », « tresor », « meteores ». Ici, son libellé écrit correctement ; l'identifiant s'en déduit (accents ôtés,
     espaces changées en tirets). Tout mot-clé d'un jeu officiel doit y figurer (scripts/test-pages.js) ; celui d'un
     créateur, absent de la liste, s'affiche tel qu'il l'a écrit. */
  const TAG_LABEL_LIST = [
    'alignement', 'annonces', 'artillerie', 'athlétisme', 'aventure', 'balle', 'bombes', 'bonus', 'boss', 'boules',
    'buzzer', 'canons', 'cartes', 'cascades', 'caveau', 'chantier', 'chars', 'complice', 'corde', 'couleurs', 'course',
    'déduction', 'défilement', 'écriture', 'équipes', 'espace', 'esquive', 'évasion', 'explosion', 'explosions',
    'fantômes', 'fête', 'feu rouge', 'foule', 'géant', 'gemmes', 'graines', 'gravité', 'grille', 'humour', 'indices',
    'jetons', 'kermesse', 'labyrinthe', 'lutte', 'mèmes', 'mensonge', 'météores', 'minorité', 'multi-balles', 'musique',
    'néon', 'niveaux', 'notes', 'obus', 'paires', 'passe', 'patate', 'pétanque', 'pièces', 'pièges', 'piment', 'planètes',
    'plateau', 'plateforme', 'pommes', 'potager', 'poursuite', 'poussée', 'rapidité', 'raquette', 'record', 'rétro',
    'ring', 'rythme', 'saut', 'sauts', 'série', 'séries', 'serpents', 'sprint', 'stade', 'sumo', 'surprise', 'tempo',
    'terrain', 'tir', 'train', 'trésor', 'vent', 'vote',
    // Mots-clés des jeux officiels ajoutés le 2026-11-14 au soir.
    'aller-retour', 'badauds', 'battle royale', 'boucles', 'bousculade', 'briques', 'cabaret', 'cactus', 'catastrophes',
    'chaos', 'conquête', 'crabes', 'cris', 'croissance', 'culture', 'culture générale', 'devinette', 'duel', 'dynamite',
    'éclair', 'escalade', 'escalier', 'foot', 'fusées', 'givre', 'glouton', 'gouffre', 'île', 'lanternes', 'lave',
    'leurres', 'lucioles', 'mégaphone', 'micro-défis', 'mime', 'mine', 'mots', 'mouette', 'navire', 'neige', 'oiseaux',
    'ordres', 'panique', 'parade', 'parole', 'peinture', 'physique', 'pistolet à eau', 'plateformes', 'portes',
    'questions', 'quiz', 'ressort', 'robots', 'soirée', 'survie', 'territoire', 'toits', 'tour', 'tours', 'traître',
    'un bouton', 'usine', 'vaisseau', 'ville', 'volcan', 'western',
    // Mots-clés de Boom Royal, premier jeu plat à modes (2026-11-28). NOTE 2026-12 (2.13.1, S7) : le jeu dit « bombes »
    //   (plus haut) ; 'pétards' reste lisible pour un jeu du Studio qui l'aurait pris.
    'coop', 'palais', 'pétards', 'tour par tour',
  ];
  function tagId(text) {
    return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ /g, '-');
  }
  const TAG_LABELS = {};
  for (const text of TAG_LABEL_LIST) TAG_LABELS[tagId(text)] = text;

  /* Libellé d'un mot-clé : tagLabel('petanque') → 'pétanque' ; un mot-clé inconnu se rend tel quel. */
  function tagLabel(id) {
    const key = String(id === undefined || id === null ? '' : id);
    return Object.prototype.hasOwnProperty.call(TAG_LABELS, key) ? TAG_LABELS[key] : key;
  }

  /* Le jeu porte-t-il cette étiquette, à n'importe quel rang ? Règle de la rangée Genre du catalogue. */
  function hasGenre(game, id) {
    return genresOf(game).indexOf(String(id)) >= 0;
  }

  /* NOTE 2026-11 : un seul libellé du temps par tour pour tout le site (cartes, fiche, Studio) : la relecture avait
     trouvé « 6 s », « 6 secondes par tour » et « 6 s par coup » pour la même valeur. '' si la durée n'est pas connue. */
  function turnLabel(seconds) {
    const value = Number(seconds);
    return Number.isInteger(value) && value > 0 ? value + ' s par coup' : '';
  }

  /* Rythme d'un jeu avec son temps par tour : « Temps réel », « Tour par tour · 8 s par coup », « Mixte · 5 s par coup ».
     Le temps n'est ajouté qu'aux rythmes à tours (turns, mixed) ; un rythme inconnu rend ''. */
  function modeLabel(mode, seconds) {
    const name = label('mode', mode);
    const turn = mode === 'realtime' ? '' : turnLabel(seconds);
    return name && turn ? name + ' · ' + turn : name;
  }

  /* Libellés d'une liste d'identifiants, les inconnus en moins : labels('genre', ['bluff', 'x']) → ['Bluff']. */
  function labels(kind, ids) {
    return [].concat(ids || []).map(function (id) { return label(kind, id); }).filter(Boolean);
  }

  /* Valeur connue d'un champ v1.4 d'un GameCard, sinon celle d'avant (DEFAULTS) : un ancien serveur ne la rend pas. */
  function known(kind, value) {
    return find(kind, value) ? String(value) : DEFAULTS[kind];
  }
  function formatOf(game) { return known('format', game && game.format); }
  function goalOf(game) { return known('goal', game && game.goal); }
  function styleOf(game) { return known('style', game && game.style); }

  /* Thème musical déclaré par le jeu ; '' s'il n'en déclare pas : le site n'affirme rien qu'il ne sait pas. */
  function musicOf(game) {
    const own = game && game.music;
    return find('music', own) ? String(own) : '';
  }

  /* Nombre de niveaux d'une aventure (SPEC.md §14 ; 2 à 25 depuis la v1.16, STAGES_MAX du noyau) ; null hors aventure ou
     si l'API ne le rend pas. NOTE 2026-12 (2.13.3) : resté à 20, il taisait les niveaux d'une aventure de 21 à 25. */
  const STAGES_MIN = 2;
  const STAGES_MAX = 25;
  function stagesOf(game) {
    if (formatOf(game) !== 'adventure') return null;
    const value = Number(game.stages);
    return Number.isInteger(value) && value >= STAGES_MIN && value <= STAGES_MAX ? value : null;
  }

  /* Manches d'un match (PROTOCOL §17.3 : `wins` de 1 à 9, `max` de `wins` à 15) : { wins, max }, ou null hors match ou si
     l'API ne les rend pas. */
  const ROUND_WINS_MAX = 9;
  const ROUNDS_MAX = 15;
  function roundsOf(game) {
    if (formatOf(game) !== 'match' || !game.rounds) return null;
    const wins = Number(game.rounds.wins);
    const max = Number(game.rounds.max);
    const ok = Number.isInteger(wins) && Number.isInteger(max) && wins >= 1 && wins <= ROUND_WINS_MAX && max >= wins &&
      max <= ROUNDS_MAX;
    return ok ? { wins: wins, max: max } : null;
  }

  /* « Manche », « Aventure · 4 niveaux », « Survie », « Match en manches · premier à 3 » : seule forme du format avec
     son détail, pour tout le site. */
  function formatLabel(game) {
    const name = label('format', formatOf(game));
    const stages = stagesOf(game);
    if (stages) return name + ' · ' + stages + ' niveaux';
    const rounds = roundsOf(game);
    /* 2.13.2 (chasse ch-site-relais D2) : un match à une seule manche gagnante est une « Manche ». */
    if (rounds && rounds.wins === 1 && formatOf(game) === 'match') return label('format', 'round');
    return rounds && rounds.wins > 1 ? name + ' · premier à ' + rounds.wins : name;
  }

  /* Modes d'un même jeu (PROTOCOL §17.2 : 2 à 4, `meta().variants`, le premier est celui par défaut) : [{ id, label, tagline? }]
     valides d'un GameCard, [] s'il n'en a pas (jeu à un seul mode, ancien serveur). Le libellé est celui du créateur :
     il ne s'écrit que par textContent. */
  const VARIANTS_MIN = 2;
  const VARIANTS_MAX = 4;
  const VARIANT_ID = /^[a-z][a-z0-9]{1,11}$/;
  function variantsOf(game) {
    const raw = game && Array.isArray(game.variants) ? game.variants : [];
    const out = [];
    for (const v of raw) {
      const ok = v && VARIANT_ID.test(String(v.id)) && typeof v.label === 'string' && v.label.trim().length >= 2;
      if (!ok || out.some(function (w) { return w.id === v.id; })) continue;
      const line = { id: String(v.id), label: v.label.trim().slice(0, 16) };
      // NOTE 2026-12-22 (2.13.2, S68) : la phrase de la carte du mode (10 à 80 caractères, K4), seulement si elle existe.
      const tag = typeof v.tagline === 'string' ? v.tagline.trim().slice(0, 80) : '';
      if (tag) line.tagline = tag;
      out.push(line);
    }
    return out.length >= VARIANTS_MIN ? out.slice(0, VARIANTS_MAX) : [];
  }
  /* « 3 modes » ; '' pour un jeu à un seul mode. Seule forme du site (grille, fiche, pages statiques). */
  function variantsLabel(game) {
    const n = variantsOf(game).length;
    return n ? n + ' modes' : '';
  }

  /* Rendu d'un GameCard : 'flat' s'il le déclare. NOTE 2026-11 : un serveur ou un index qui ne recopie pas encore
     `render` se trahit par ses aperçus, de 640 × 360 en rendu plat (PROTOCOL §17.1) contre 320 × 180. */
  function renderOf(game) {
    if (!game) return 'pixel';
    const clip = game.media && game.media.clip;
    return game.render === 'flat' || (clip && Number(clip.w) >= 640) ? 'flat' : 'pixel';
  }

  /* Record d'un jeu de survie (GameCard.record, PROTOCOL.md §11.3) : un nombre positif, sinon null. NOTE 2026-11 : la
     valeur est indicative (un hôte peut tricher) ; elle se montre comme un défi, jamais comme un classement. */
  function recordOf(game) {
    if (formatOf(game) !== 'survival') return null;
    const value = Number(game.record);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  /* « Record : 1 250 » ; '' sans record. */
  function recordLabel(value) {
    const score = Number(value);
    return Number.isFinite(score) && score > 0 ? 'Record : ' + Math.round(score).toLocaleString('fr-FR') : '';
  }

  function deepFreeze(value) {
    if (value && typeof value === 'object') {
      Object.freeze(value);
      for (const key of Object.keys(value)) deepFreeze(value[key]);
    }
    return value;
  }

  // NOTE 2026-12 (S7, PROTOCOL §40.1) : le mot visible de la salle commune est « groupe » (masculin), à la place de
  //   « session » (DEPRECATED 2026-12), elle-même à la place de « soirée ». Côté site, il ne s'écrit qu'ici ; le SDK a
  //   le sien (ArcadianKernel.WORDS), comparé par scripts/test-groupe.js. Minuscules : la majuscule se pose à l'affichage.
  // NOTE 2026-12 (2.14.4 (D-488)) : un groupe n'a plus de paramètres ; les noms de ses accès et de sa liste de jeux sont partis.
  const WORDS = {
    group: 'groupe', groups: 'groupes', host: 'hôte',
  };

  /* Visuels d'options (2.13.1, demande 2 du propriétaire du 2026-12-19 : toute option choisie se montre par une image
     parlante). Les fichiers vivent dans /assets/options/<groupe>/<option>[-<valeur>].svg ; leur manifeste
     (assets/options/index.json) part avec le site depuis la 2.13.3 (E1), mais une page ne l'attend pas pour se
     dessiner. NOTE 2026-12-19 : le chemin se déduit de la clé canonique, « groupe.places.4 » donnant
     /assets/options/groupe/places-4.svg ; les clés d'alias du manifeste (site.*, studio.equipes.*, manette.son.*…) ne
     servent pas ici, une page nomme la clé d'origine (contrôlé par scripts/test-site-envoye.js). Une clé hors de cette forme rend ''. */
  const OPTION_KEY = /^[a-z]+(\.[a-z0-9-]+){1,2}$/;
  function optionSrc(key) {
    if (typeof key !== 'string' || !OPTION_KEY.test(key)) return '';
    const parts = key.split('.');
    return '/assets/options/' + parts[0] + '/' + parts.slice(1).join('-') + '.svg';
  }

  root.ArcadianTaxonomy = deepFreeze({
    WORDS: WORDS, optionSrc: optionSrc,
    modes: modes, genres: genres, pads: pads, layouts: layouts, players: players, phones: phones,
    formats: formats, goals: goals, styles: styles, musics: musics, envies: envies, renders: renders, DEFAULTS: DEFAULTS,
    label: label, hint: hint, icon: icon, padOf: padOf, fitsPlayers: fitsPlayers, phoneOf: phoneOf,
    genresOf: genresOf, tagsOf: tagsOf, tagLabel: tagLabel, TAG_LABELS: TAG_LABELS, hasGenre: hasGenre, labels: labels,
    turnLabel: turnLabel, modeLabel: modeLabel,
    formatOf: formatOf, goalOf: goalOf, styleOf: styleOf, musicOf: musicOf, stagesOf: stagesOf, roundsOf: roundsOf,
    formatLabel: formatLabel, recordOf: recordOf, recordLabel: recordLabel,
    variantsOf: variantsOf, variantsLabel: variantsLabel, renderOf: renderOf,
    MAX_GENRES: MAX_GENRES, MAX_TAGS: MAX_TAGS, TAG_FORMAT: TAG_FORMAT,
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
