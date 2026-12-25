/* Arcadian — ruban « Ton groupe est ouvert » (accueil et page « Groupes » ; 2.13.2, vague 2 point 5).
   Rôle : quand cet ordinateur tient encore un groupe vivant, le dire en haut de la page, avec « Reprendre » (retour à
     l'écran du groupe, /play.html) et « Fermer le groupe » (même question et même ticket que le bandeau de chrome.js).
   NOTE 2026-12-25 (2.14.2, D-462, PROTOCOL §95) : au téléphone, le même ruban dit les groupes ouverts où son compte a tenu
     une place, privés compris, avec « Rejoindre » : un toucher et la manette y rentre, sans code. Publie aussi
     window.ArcadianMyGroups.read(), la liste des groupes lue au nom de ce compte (jeton en Authorization, jamais ailleurs).
   Contrat : après /js/config.js, /js/api.js et /js/chrome.js ; la page porte un élément #groupe-ruban (vide, hidden).
     La règle de vie (groupe gardé par l'écran hôte dans localStorage « arcadian.soiree », date, lecture de GET
     /api/groups, lectures passées par la page « Groupes » sur « arcadian:groups ») est celle de chrome.js
     (window.ArcadianGroupLife), seule pour tout le site : ce fichier n'en garde que l'affichage. Publie
     window.ArcadianGroupRibbon.state() et l'événement « arcadian:ribbon » ({ open, name }) pour la carte « Créer un groupe ».
   Invariants : le secret de l'hôte n'est jamais lu ; le nom est posé en textContent ; un groupe dont on ne peut pas
     montrer qu'il vit ne s'annonce pas.
   NOTE 2026-12 (2.13.2, demande du propriétaire du 2026-12-21) : « Créer un groupe » l'avait remis dans un groupe déjà
     quitté. Cause : /play.html sans paramètre reprend le groupe gardé (startGroup de shell.js), même quand le relais l'a
     brûlé entre-temps (il renaît alors sous un autre code avec le même nom et les mêmes options). Un groupe ne s'annonce
     donc que s'il vit (règle de chrome.js). Le bandeau de chrome.js et ce ruban ne font plus qu'un : même règle, mêmes
     mots ; sur une page qui porte #groupe-ruban, le bandeau se tait et le ruban parle. L'attribut data-groupe-ruban de
     <html> (« on », ou « gone » quand la liste a montré le groupe fermé) reste pour groupe-ruban.css et les tests.
   Testé par : scripts/test-groupe-acces.js (partie B, page « Groupes » et accueil dans jsdom), scripts/test-partie-en-cours.js
     (« Regarder ici » et « Se reconnecter » confiés par screen-hint.js). */
(() => {
  // Joueur connecté (Google, nom de compte), sinon le compte du téléphone : le même choix que la manette.
  function token() {
    for (const key of ['arcadian.player', 'arcadian.device']) {
      try {
        const p = JSON.parse(window.localStorage.getItem(key))
        if (p && typeof p.token === 'string' && p.token && Number(p.exp) > Date.now()) return p.token
      } catch { /* illisible ou stockage refusé : personne */ }
    }
    return ''
  }
  // Pas par ArcadianAPI.get, qui joindrait le jeton de session du site. Un échec retombe sur la lecture de tout le monde,
  // qui sait attendre un serveur endormi et dire pourquoi elle échoue.
  async function read() {
    const api = window.ArcadianAPI
    const mine = token()
    if (mine) {
      try {
        const res = await fetch(api.url('/groups'), { headers: { Accept: 'application/json', Authorization: 'Bearer ' + mine }, cache: 'no-store' })
        if (res.ok) return await res.json()
      } catch { /* la lecture sans jeton dira l'erreur */ }
    }
    return api.get('/groups')
  }
  // On entre dans un groupe avec son téléphone : même mesure que la page « Groupes ».
  const phone = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) <= 820
  const joinPath = (id) => '/c.html?groupe=' + encodeURIComponent(id)
  // Les siens, bien formés ; le nom n'a de sens que posé en textContent.
  const mineOf = (rows) => (Array.isArray(rows) ? rows : [])
    .filter((g) => g && g.mine === true && typeof g.id === 'string' && /^[A-Za-z0-9_-]{8,32}$/.test(g.id))
    .map((g) => ({
      id: g.id, name: typeof g.name === 'string' ? g.name.trim().slice(0, 24) : '',
      count: Number.isInteger(g.count) ? g.count : null, max: Number.isInteger(g.max) ? g.max : null,
      game: g.game && typeof g.game.title === 'string' ? g.game.title.slice(0, 48) : '',
    }))
  window.ArcadianMyGroups = Object.freeze({ token, read, phone, joinPath, mineOf })
})();

(() => {
  const life = window.ArcadianGroupLife
  // Sans chrome.js, aucune règle de vie : rien d'annoncé, plutôt qu'un groupe peut-être fermé.
  if (!life) return
  const HOME = life.home
  const tax = window.ArcadianTaxonomy
  const WORDS = (tax && tax.WORDS) || { group: 'groupe' }
  const GROUP = WORDS.group || 'groupe'

  function el(tag, props, children) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue
      if (key === 'text') node.textContent = value
      else if (key === 'class') node.className = value
      else node.setAttribute(key, value === true ? '' : value)
    }
    for (const child of children || []) if (child) node.append(child)
    return node
  }

  let box = null
  let built = null
  function build() {
    if (built) return built
    const title = el('strong', { class: 'g-ruban__title' })
    const more = el('span', { class: 'g-ruban__more' })
    const resume = el('a', { class: 'btn btn--sm btn--primary', href: HOME, 'data-ruban': 'reprendre', text: 'Reprendre' })
    const end = el('button', { type: 'button', class: 'btn btn--sm', 'data-ruban': 'fermer', text: 'Fermer le ' + GROUP })
    // Le choix sans danger est le bouton plein : on ne ferme pas le groupe de tout le monde par un toucher distrait.
    const keep = el('button', { type: 'button', class: 'btn btn--sm btn--primary', 'data-ruban': 'garder', text: 'Garder le ' + GROUP })
    const yes = el('a', { class: 'btn btn--sm', href: HOME + '?fin=1' + life.backHere(), 'data-ruban': 'oui', text: 'Oui, fermer' })
    // NOTE 2026-12 (2.13.2) : « Regarder ici » et « Se reconnecter » du bandeau de l'écran distant, quand il parle du
    //   même groupe (règle et pièces dans chrome.js, holdsSeat et screenParts) : un seul bandeau en haut de la page.
    const screen = typeof life.screenParts === 'function' ? life.screenParts() : { note: null, watch: null, relogin: null }
    const actions = el('div', { class: 'g-ruban__actions' }, [resume, screen.watch, screen.relogin, end])
    const ask = el('div', { class: 'g-ruban__ask', role: 'group', 'aria-label': 'Fermeture du ' + GROUP, hidden: true }, [
      el('span', { text: 'Fermer le ' + GROUP + ' pour tout le monde ?' }),
      el('div', { class: 'g-ruban__actions' }, [yes, keep]),
    ])
    const inner = el('div', { class: 'g-ruban__in', role: 'region', 'aria-label': 'Ton ' + GROUP + ' ouvert' }, [
      el('p', { class: 'g-ruban__info' }, [el('span', { class: 'g-ruban__live', 'aria-hidden': 'true' }), title, more, screen.note]),
      actions, ask,
    ])
    const asking = (on) => {
      ask.hidden = !on
      actions.hidden = on
      if (on) keep.focus()
      else end.focus()
    }
    end.addEventListener('click', () => asking(true))
    keep.addEventListener('click', () => asking(false))
    inner.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ask.hidden) asking(false) })
    // Sans sessionStorage, le lien reste ?fin=1 : l'écran hôte pose alors lui-même la question.
    yes.addEventListener('click', (e) => {
      const t = life.ticket()
      if (!t) return
      e.preventDefault()
      window.location.assign(HOME + '?fin=' + t + life.backHere())
    })
    box.replaceChildren(inner)
    built = { title, more, ask, actions }
    return built
  }

  let last = ''
  function render(s) {
    const { k, live } = s
    const open = live === true
    const root = document.documentElement
    if (open) root.setAttribute('data-groupe-ruban', 'on')
    else if (k && live === false) root.setAttribute('data-groupe-ruban', 'gone')
    else root.removeAttribute('data-groupe-ruban')
    const key = open ? [k.name, k.count, k.game].join('|') : ''
    if (box) {
      if (!open) paintMine()
      else if (key !== last || !built) {
        const b = build()
        box.hidden = false
        shownMine = ''
        document.documentElement.removeAttribute('data-mon-groupe')
        b.title.textContent = k.name ? 'Ton ' + GROUP + ' « ' + k.name + ' » est ouvert' : 'Ton ' + GROUP + ' est ouvert'
        const bits = []
        if (k.count !== null) bits.push(k.count === 0 ? 'aucun joueur pour l’instant' : k.count + (k.count > 1 ? ' joueurs' : ' joueur'))
        if (k.game) bits.push(k.game)
        b.more.textContent = bits.join(' · ')
        b.more.hidden = !bits.length
      }
    }
    if (key !== last) {
      last = key
      window.dispatchEvent(new CustomEvent('arcadian:ribbon', { detail: { open, name: open ? k.name : '' } }))
    }
  }

  /* ---------- Le groupe de ce compte, au téléphone (D-462, PROTOCOL §95) ---------- */

  const My = window.ArcadianMyGroups
  const MINE_MS = 30 * 1000
  let mine = []
  let shownMine = ''
  function paintMine() {
    const list = My.phone() ? mine.slice(0, 3) : []
    const key = JSON.stringify(list)
    if (key === shownMine && !built) return
    shownMine = key
    built = null
    box.hidden = !list.length
    // Un seul bandeau par groupe : celui de l'écran distant propose de le regarder ici, sur ce petit écran.
    document.documentElement.toggleAttribute('data-mon-groupe', list.length > 0)
    box.replaceChildren(...list.map((g) => {
      const bits = [g.count === null || g.max === null ? '' : g.count + ' / ' + g.max, g.game].filter(Boolean)
      return el('div', { class: 'g-ruban__in', role: 'region', 'aria-label': 'Ton ' + GROUP + ' ouvert' }, [
        el('p', { class: 'g-ruban__info' }, [
          el('span', { class: 'g-ruban__live', 'aria-hidden': 'true' }),
          el('strong', { class: 'g-ruban__title', text: g.name ? 'Ton ' + GROUP + ' « ' + g.name + ' » est ouvert' : 'Ton ' + GROUP + ' est ouvert' }),
          bits.length ? el('span', { class: 'g-ruban__more', text: bits.join(' · ') }) : null,
        ]),
        el('div', { class: 'g-ruban__actions' }, [
          el('a', { class: 'btn btn--sm btn--primary', href: My.joinPath(g.id), rel: 'nofollow', 'data-ruban': 'rejoindre', text: 'Rejoindre' }),
        ]),
      ])
    }))
  }

  // La page « Groupes » lit déjà la liste et la passe par « arcadian:groups » ; l'accueil la lit ici, page visible.
  async function lookMine() {
    if (document.visibilityState === 'hidden' || !My.phone()) return
    if (!My.token()) mine = []
    else try { mine = My.mineOf((await My.read()).groups) } catch { return }
    render(life.state())
  }
  function followMine() {
    document.head.append(el('style', { text: 'html[data-mon-groupe] #screen-hint { display: none; }' }))
    window.addEventListener('arcadian:groups', (e) => {
      const d = (e && e.detail) || {}
      if (!d.ok) return
      mine = My.mineOf(d.rows)
      render(life.state())
    })
    if (document.getElementById('groupes-list')) return
    lookMine()
    setInterval(lookMine, MINE_MS)
    document.addEventListener('visibilitychange', lookMine)
  }

  window.ArcadianGroupRibbon = Object.freeze({
    state() { const s = life.state(); return { open: s.live === true, name: s.k ? s.k.name : '' } },
  })

  function start() {
    box = document.getElementById('groupe-ruban')
    life.subscribe(render)
    if (box) followMine()
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
