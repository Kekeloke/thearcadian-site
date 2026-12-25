/*
 * Cadre du bac à sable : fabrique le document (srcdoc) de l'iframe qui fait tourner un jeu.
 * Rôle : un seul endroit pour ce document, partagé par l'écran hôte (sdk/host/shell.js) et le miroir du
 *   téléphone (sdk/controller/mirror.js) : les deux iframes doivent être identiques pour rejouer la même manche.
 * Contrat : PROTOCOL.md §3 (CSP sans réseau, puis noyau, jeu et amorce, dans cet ordre) et §9.3 (maillon « Cadre »).
 *   globalThis.ArcadianFrame = { CSP, srcdoc(kernelSrc, gameSrc, sandboxSrc, opts) → chaîne HTML } ; aussi require() sous Node.
 *   opts.lowLatency (2.13.3, PROTOCOL §48.6) : marque <html data-lowlat="1">, lue par FlatCanvasSurface ; absent, le
 *   document est à l'octet celui d'avant. opts.layers === false (PROTOCOL §48.7) : marque data-calques="0", calques éteints.
 *   opts.signs (2.13.3, E45, PROTOCOL §60.5) : le cadre dit où en est son démarrage par { arc: 1, t: 'sign', n } (0 le
 *   document s'exécute, 1 le noyau est lu, 2 le jeu est lu), avant le ready de l'amorce. opts.proved : fichier déjà jugé
 *   à la fabrication, le noyau ne le rejuge pas. Sans eux (miroir), le document est à l'octet celui d'avant.
 * Invariants : aucun source ne peut fermer sa balise <script> ni ouvrir un commentaire HTML ; le document n'autorise
 *   que les scripts et styles en ligne et les images data: (aucune requête réseau possible depuis le jeu).
 * Testé par : scripts/test-e2e.js (écran hôte), scripts/test-chargement.js (signes de démarrage).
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

  // window.parent se lit avant le code du jeu, comme le fait le noyau : un jeu ne peut pas taire ces signes.
  function bootScript(proved) {
    return '(function(){var p=window.parent;window.ArcadianBoot=Object.freeze({proved:' + (proved ? 'true' : 'false')
      + ',sign:function(n){p.postMessage({arc:1,t:"sign",n:n},"*")}});ArcadianBoot.sign(0)})()';
  }
  // data-signe : le harnais des suites distingue ainsi ces lignes des trois sources.
  function signScript(on, src) {
    return on ? '<script data-signe>' + src + '</script>' : '';
  }

  function srcdoc(kernelSrc, gameSrc, sandboxSrc, opts) {
    var signs = Boolean(opts && opts.signs === true);
    return '<!doctype html><html' + (opts && opts.lowLatency === true ? ' data-lowlat="1"' : '') + (opts && opts.layers === false ? ' data-calques="0"' : '') + '><head><meta charset="utf-8">'
      + '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">'
      + '<style>' + PAGE_STYLE + '</style>'
      + '</head><body>' + signScript(signs, bootScript(signs && opts.proved === true)) + inlineScript(kernelSrc)
      + signScript(signs, 'ArcadianBoot.sign(1)') + inlineScript(gameSrc) + signScript(signs, 'ArcadianBoot.sign(2)')
      + inlineScript(sandboxSrc) + '</body></html>';
  }

  root.ArcadianFrame = Object.freeze({ CSP: CSP, srcdoc: srcdoc });
  if (typeof module === 'object' && module && module.exports) module.exports = root.ArcadianFrame;
})(typeof globalThis !== 'undefined' ? globalThis : this);
