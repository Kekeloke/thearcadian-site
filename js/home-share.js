/* Arcadian — bouton « Partager » de l'accueil (web/index.html).
   Rôle : partage du site par le menu natif du téléphone (Web Share API), avec repli sur la copie du lien.
   Contrat : chaque <button data-share> porte data-share-title, data-share-text et data-share-url (chemin relatif,
     résolu contre ARCADIAN.SITE_URL de config.js) ; un <p data-share-status> frère annonce « Lien copié ». Le bouton
     naît caché (classe `hidden`) et n'apparaît qu'une fois ce script chargé : sans JavaScript il ne promet rien.
   Invariants : aucune adresse de production écrite ici ; aucun script en ligne (CSP) ; rien n'est envoyé à un tiers ;
     l'annulation du menu natif n'est pas une erreur. */
(function () {
  'use strict';

  /* NOTE 2026-11 : SITE_URL vient de config.js (seul endroit des adresses). Sans lui (page ouverte hors du site),
     on retombe sur l'origine de la page plutôt que d'inventer un domaine. */
  function absolute(path) {
    const base = (window.ARCADIAN && window.ARCADIAN.SITE_URL) || window.location.origin;
    try { return new URL(path || '/', base).href; } catch (e) { return base; }
  }

  /* Repli sans presse-papiers asynchrone (page en http sur le réseau local, vieux navigateur). */
  function copyOld(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let done = false;
    try { done = document.execCommand('copy'); } catch (e) { done = false; }
    area.remove();
    return done;
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return copyOld(text); });
    }
    return Promise.resolve(copyOld(text));
  }

  function wire(button) {
    const status = button.parentElement && button.parentElement.querySelector('[data-share-status]');
    const label = button.textContent;
    let timer = 0;
    function say(message) {
      if (status) status.textContent = message;
      button.textContent = message;
      clearTimeout(timer);
      timer = setTimeout(function () { button.textContent = label; if (status) status.textContent = ''; }, 2600);
    }
    button.addEventListener('click', function () {
      const url = absolute(button.dataset.shareUrl);
      const data = { title: button.dataset.shareTitle || document.title, text: button.dataset.shareText || '', url: url };
      if (navigator.share) {
        navigator.share(data).catch(function (error) {
          if (error && error.name === 'AbortError') return;
          copy(url).then(function (ok) { say(ok ? 'Lien copié' : url); });
        });
        return;
      }
      copy(url).then(function (ok) { say(ok ? 'Lien copié' : url); });
    });
    button.classList.remove('hidden');
  }

  for (const button of document.querySelectorAll('button[data-share]')) wire(button);
})();
