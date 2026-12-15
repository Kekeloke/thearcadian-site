/* Rôle : garde de la manette pour un navigateur trop ancien (lot 2.12.1, COMPAT-TELEPHONES F6).
   Contrat : lu par c.html juste après <main id="pad">, avant tous les autres scripts. S'il manque une brique dont la
   manette ne peut se passer, il écrit dans #pad un message en français et pose window.ArcadianTooOld = true ; mount()
   de controller.js sort alors sans rien construire. Un navigateur qui ne sait même pas lire controller.js (avant
   ES2018) garde ce message : l'appel en ligne de c.html y échoue sans dommage.
   Invariants : ES5 strict seulement (ni let, ni flèche, ni gabarit), aucun script en ligne (CSP de c.html, script-src
   'self' et une seule empreinte), aucun réseau.
   NOTE 2026-12 (2.12.1) : seuils relevés par l'audit (matrice de compatibilité) : sans globalThis (Chrome avant 71),
   la page restait noire ; sans replaceChildren (avant Chrome 86, iOS 14), les écrans d'avant-partie cassaient après
   l'entrée en salle ; sans inset ni gap en flex (avant Chrome 87, iOS 14.1), la manette se repliait sur son contenu ;
   sans Pointer Events (avant iOS 13), les commandes de jeu restaient mortes. On refuse dès le seuil « manette
   entière », plus sûr qu'une manette à moitié cassée. */
(function () {
  'use strict'

  function missing() {
    var css = window.CSS && typeof window.CSS.supports === 'function' ? window.CSS : null
    if (typeof globalThis === 'undefined') return 'globalThis'
    if (typeof Element === 'undefined' || typeof Element.prototype.replaceChildren !== 'function') return 'replaceChildren'
    if (typeof window.PointerEvent !== 'function') return 'PointerEvent'
    // inset est arrivé après le gap des conteneurs flex partout (Chrome 87 contre 84, Firefox 66 contre 63, Safari
    // 14.1 les deux) : il le garantit, sans mesure de mise en page. Sans CSS.supports (plus ancien que tout le reste,
    // déjà refusé plus haut), on ne conclut rien.
    if (css && !css.supports('inset', '0')) return 'inset'
    return ''
  }

  var lack = ''
  try { lack = missing() } catch (err) { lack = 'erreur' }
  if (!lack) return
  window.ArcadianTooOld = lack
  var pad = document.getElementById('pad')
  if (!pad) return
  while (pad.firstChild) pad.removeChild(pad.firstChild)
  var box = document.createElement('div')
  box.className = 'pad-old'
  box.setAttribute('role', 'alert')
  // Styles posés par le script (permis par la CSP) : la feuille de la manette peut ne pas tenir sur ce navigateur.
  box.style.padding = '32px 24px'
  box.style.maxWidth = '420px'
  box.style.margin = '0 auto'
  box.style.font = '600 18px/1.5 system-ui, sans-serif'
  box.style.color = '#ffffff'
  box.style.textAlign = 'center'
  var title = document.createElement('p')
  title.style.fontWeight = '800'
  title.style.fontSize = '22px'
  title.appendChild(document.createTextNode('Ton navigateur est trop ancien pour servir de manette.'))
  var how = document.createElement('p')
  how.appendChild(document.createTextNode('Mets à jour Chrome ou Safari, puis rescanne le QR code.'))
  box.appendChild(title)
  box.appendChild(how)
  pad.appendChild(box)
})()
