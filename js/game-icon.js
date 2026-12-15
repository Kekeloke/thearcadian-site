/* Icône de l'onglet d'un jeu (écran hôte play.html, manette c.html).
   NOTE 2026-12 (demande du propriétaire) : séparation stricte (SPEC §16, Q5) : un jeu qui a sa propre identité ne montre
   pas l'icône d'Arcadian dans l'onglet. Un tel jeu livre sa couverture (art, v1.9) dans /assets/games/<slug>/art/ ; on
   en tire un carré centré. Un jeu sans couverture (jeux pixel d'avant) garde l'icône d'Arcadian, son habillage.
   Chargé dans <head> juste après les balises d'icône, sans attendre : il les retire tout de suite quand l'adresse nomme
   un jeu, pour que le navigateur n'affiche pas d'abord celle d'Arcadian, puis les remet si le jeu n'a pas de couverture.
   L'écran hôte change de jeu sans recharger (g= réécrit dans l'adresse) : l'adresse est relue de temps en temps. */
(function () {
  'use strict';
  const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
  const SIZE = 64;
  const CHECK_MS = 1500;
  const head = document.head;
  const original = Array.from(head.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]'));
  let current = null;

  function slugOf() {
    const g = new URLSearchParams(location.search).get('g') || '';
    return SLUG.test(g) ? g : '';
  }
  function setLinks(links) {
    for (const node of head.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')) node.remove();
    for (const node of links) head.appendChild(node);
  }
  function iconLink(href) {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.href = href;
    return link;
  }
  function apply(slug) {
    if (slug === current) return;
    current = slug;
    if (!slug) { setLinks(original); return; }
    // Icône vide en attendant : sans elle, le navigateur irait chercher /favicon.ico, celle d'Arcadian.
    setLinks([iconLink('data:,')]);
    const cover = new Image();
    cover.onload = function () {
      if (current !== slug) return;
      try {
        const side = Math.min(cover.naturalWidth, cover.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = SIZE;
        canvas.getContext('2d').drawImage(cover, (cover.naturalWidth - side) / 2, (cover.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
        setLinks([iconLink(canvas.toDataURL('image/png'))]);
      } catch (error) {
        setLinks([iconLink('/assets/games/' + slug + '/art/cover.png')]);
      }
    };
    cover.onerror = function () { if (current === slug) setLinks(original); };
    cover.src = '/assets/games/' + slug + '/art/cover.png';
  }

  apply(slugOf());
  setInterval(function () { apply(slugOf()); }, CHECK_MS);
})();
