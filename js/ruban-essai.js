/* Arcadian — ruban « ESSAI » du staging (D-481, PROTOCOL §98).
   Rôle : dire partout, sans gêner, qu'on est sur le staging et non sur le vrai site : « ESSAI · version », et « remis à
     zéro à chaque veille » quand GET /api/health répond durable: false (staging sans base à lui).
   Contrat : demandé par /js/config.js sur un hôte de staging seulement ; aucune page de la production ne le charge. Rien
     dans une page tenue dans un cadre (le miroir v.html) : celle qui l'entoure porte déjà le ruban.
   Invariants : jamais sur le terrain ni sur un bouton. Page du site et porte de l'écran distant : une ligne à elle, tout en
     haut, dans le fil de la page. Manette : dans la bande du bas où aucun bouton n'entre (--bas, sdk/controller/bas.css).
     Écran du groupe : dans la marge vide au-dessus des étapes, et rien pendant la partie, que le jeu remplit. Il ne prend
     jamais un toucher ni un clic (pointer-events), et passe sous toute fenêtre.
   Testé par : scripts/test-staging.js ; à l'écran, la recette du §98. */
(() => {
  let framed = true
  try { framed = window.self !== window.top } catch { framed = true }
  if (framed) return

  const STYLE = `
.essai { margin: 0; padding: 3px 10px; box-sizing: border-box; background: #F2C063; color: #141233; font: 700 12px/16px 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif;
  letter-spacing: 0; text-align: center; text-transform: none; text-shadow: none; pointer-events: none; -webkit-user-select: none; user-select: none; }
.essai--pad, .essai--ecran { position: fixed; left: 50%; transform: translateX(-50%); max-width: calc(100vw - 24px); overflow: hidden; border-radius: 999px;
  padding: 1px 10px; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.essai--pad { bottom: calc(var(--bas, 64px) - 24px); z-index: 59; }
.essai--ecran { top: 4px; z-index: 31; }
#host[data-view='game'] ~ .essai--ecran { display: none; }
/* Petite fenêtre : la création du groupe y défile (data-fit 'flow') et monte jusqu'en haut ; la bande du bas reste vide. */
#host:has([data-fit='flow']) ~ .essai--ecran { top: auto; bottom: calc(var(--bas, 64px) - 24px); }
@media (orientation: landscape) and (max-height: 480px), (max-width: 600px) { .essai--ecran { top: auto; bottom: calc(var(--bas, 64px) - 24px); } }
`

  function mount() {
    const config = window.ARCADIAN || {}
    const pad = document.getElementById('pad')
    const host = document.getElementById('host')
    const style = document.createElement('style')
    style.textContent = STYLE
    document.head.append(style)
    const band = document.createElement('p')
    band.className = 'essai' + (pad ? ' essai--pad' : host ? ' essai--ecran' : '')
    band.setAttribute('role', 'note')
    const words = ['ESSAI', config.VERSION]
    const say = () => { band.textContent = words.filter(Boolean).join(' · ') }
    say()
    // L'écran et la manette refont le contenu de leur racine : le ruban vit à côté, jamais dedans.
    if (pad || host) document.body.append(band)
    else document.body.prepend(band)
    fetch('/api/health').then((r) => r.json()).then((health) => {
      if (health.durable !== false) return
      words.push('remis à zéro à chaque veille')
      say()
    }).catch(() => { /* serveur qui se réveille : la version suffit */ })
  }

  if (document.body && document.readyState !== 'loading') mount()
  else document.addEventListener('DOMContentLoaded', mount)
})()
