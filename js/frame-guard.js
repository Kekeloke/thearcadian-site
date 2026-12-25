/* Arcadian — garde-fou contre l'affichage d'une page du site dans le cadre d'un autre site (détournement de clic).
   Posé en tête de chaque page publiée, avant tout autre script, par scripts/deploy-pages.js (scripts/site-headers.js).
   Une page dans un cadre du site lui-même (le miroir v.html dans la manette) reste visible ; dans le cadre d'un autre
   site, elle est masquée et tente de reprendre toute la fenêtre.
   NOTE 2026-11 : GitHub Pages n'envoie ni X-Frame-Options ni frame-ancestors, et frame-ancestors est ignoré en balise
   meta : ce script les remplace sur le site en ligne. Sur un hôte qui envoie ces en-têtes (web/.htaccess), il ne
   change rien. */
(() => {
  if (window.top === window.self) return
  const home = location.origin
  const ancestors = location.ancestorOrigins
  let foreign = false
  if (ancestors && ancestors.length) {
    for (let i = 0; i < ancestors.length; i++) if (ancestors[i] !== home) foreign = true
  } else {
    // Sans ancestorOrigins (Firefox) : la fenêtre du haut se lit si elle est du site, sinon la lecture lève une erreur.
    try { foreign = window.top.location.origin !== home } catch (e) { foreign = true }
  }
  if (!foreign) return
  document.documentElement.style.setProperty('display', 'none', 'important')
  // Les navigateurs récents refusent souvent ce saut sans geste de l'utilisateur : la page reste alors masquée.
  try { window.top.location.replace(location.href) } catch (e) { /* page masquée, rien d'autre à faire */ }
})()
