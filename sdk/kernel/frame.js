/*
 * Cadre du bac à sable : fabrique le document (srcdoc) de l'iframe qui fait tourner un jeu.
 * Rôle : un seul endroit pour ce document, partagé par l'écran hôte (sdk/host/shell.js) et le miroir du
 *   téléphone (sdk/controller/mirror.js) : les deux iframes doivent être identiques pour rejouer la même manche.
 * Contrat : PROTOCOL.md §3 (CSP sans réseau, puis noyau, jeu et amorce, dans cet ordre) et §9.3 (maillon « Cadre »).
 *   globalThis.ArcadianFrame = { CSP, srcdoc(kernelSrc, gameSrc, sandboxSrc) → chaîne HTML } ; aussi require() sous Node.
 * Invariants : aucun source ne peut fermer sa balise <script> ni ouvrir un commentaire HTML ; le document n'autorise
 *   que les scripts et styles en ligne et les images data: (aucune requête réseau possible depuis le jeu).
 * Testé par : scripts/test-e2e.js (écran hôte dans un vrai navigateur).
 */
(function (root) {
  'use strict';

  var CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:";
  var PAGE_STYLE = 'html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#0a0a12}';

  // Un « </script » dans un source fermerait la balise ; « <\/script » reste équivalent dans une chaîne ou un commentaire.
  function inlineScript(src) {
    var safe = String(src).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
    return '<script>' + safe + '</script>';
  }

  function srcdoc(kernelSrc, gameSrc, sandboxSrc) {
    return '<!doctype html><html><head><meta charset="utf-8">'
      + '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">'
      + '<style>' + PAGE_STYLE + '</style>'
      + '</head><body>' + inlineScript(kernelSrc) + inlineScript(gameSrc) + inlineScript(sandboxSrc) + '</body></html>';
  }

  root.ArcadianFrame = Object.freeze({ CSP: CSP, srcdoc: srcdoc });
  if (typeof module === 'object' && module && module.exports) module.exports = root.ArcadianFrame;
})(typeof globalThis !== 'undefined' ? globalThis : this);
