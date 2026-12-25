/* « Ludovic reprend son compte (98 or) ? Oui / Non » à l'ordinateur du groupe (2.14.2, D-467, PROTOCOL §97.3).
   Rôle : un téléphone qui a tout oublié demande son compte ; l'ordinateur et le téléphone de l'hôte peuvent répondre, la
     première réponse vaut. Le relais ferme la question des deux côtés (`off`).
   Contrat : script classique attaché à globalThis.ArcadianRetrouverHote : create(env) → { on(msg), sync(), drop() }.
     on(msg) : message `find` du relais ; sync() : la phase a pu changer ; drop() : le groupe n'existe plus.
     env : { box, live() manche en cours, send(msg) → faux si le lien est coupé, face(skin, couleur) → adresse d'image ou '' }
   Invariants : rien pendant une manche, la question revient après si elle vaut encore ; elle ne prend jamais le focus :
     Entrée et Espace restent à l'étape en cours, sauf sur un bouton atteint au clavier.
   Testé par : scripts/test-retrouver-ecrans.js. */
(function () {
  'use strict'

  // Un clic destiné à ce qui était dessous ne répond pas à la place de l'hôte.
  const GUARD_MS = 350

  function create(env) {
    const doc = env.box.ownerDocument
    const el = (tag, cls, text) => {
      const n = doc.createElement(tag)
      if (cls) n.className = cls
      if (text != null) n.textContent = text
      return n
    }
    const card = el('div', 'host-find')
    card.setAttribute('role', 'group')
    card.setAttribute('aria-live', 'polite')
    card.hidden = true
    env.box.append(card)
    // Le composant garde ses touches (même règle que le lien du QR code, §38.4).
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation() })

    const finds = new Map()
    let shown = ''
    let timer = 0

    function sync() {
      clearTimeout(timer)
      const now = Date.now()
      for (const [id, f] of finds) if (f.until <= now) finds.delete(id)
      if (finds.size) timer = setTimeout(sync, Math.max(50, Math.min(...[...finds.values()].map((f) => f.until)) - now))
      const next = env.live() ? null : [...finds.values()][0]
      const id = next ? next.id : ''
      if (id === shown) return
      shown = id
      card.hidden = !next
      card.replaceChildren()
      if (!next) return
      const url = env.face(next.skin, next.color)
      if (url) {
        const img = el('img', 'host-find__face')
        img.alt = ''
        img.src = url
        card.append(img)
      }
      const words = el('p', 'host-find__words')
      words.append(el('strong', '', next.name), ' reprend son compte (' + next.gold.toLocaleString('fr-FR') + ' or) ?')
      const acts = el('div', 'host-find__acts')
      for (const [text, ok] of [['Non', false], ['Oui', true]]) {
        const b = el('button', 'btn host-find__do' + (ok ? ' btn--primary' : ''), text)
        b.type = 'button'
        b.addEventListener('click', (e) => {
          if (e.detail) b.blur()
          if (Date.now() - now < GUARD_MS || !env.send({ t: 'find', id: next.id, ok })) return
          finds.delete(next.id)
          sync()
        })
        acts.append(b)
      }
      card.append(words, acts)
    }

    return {
      sync,
      on(msg) {
        if (typeof msg.id !== 'string') return
        if (msg.off === true) finds.delete(msg.id)
        else if (typeof msg.name === 'string' && Number.isInteger(msg.gold) && msg.gold >= 0) {
          finds.set(msg.id, { id: msg.id, name: msg.name.slice(0, 24), gold: msg.gold, skin: String(msg.skin || ''),
            color: Number.isInteger(msg.color) ? msg.color : null, until: Date.now() + (Number(msg.ms) || 60000) })
        }
        sync()
      },
      drop() { finds.clear(); sync() },
    }
  }

  globalThis.ArcadianRetrouverHote = { create }
})()
