/* Rôle : garder l'identifiant du compte du téléphone en plusieurs endroits du navigateur (2.14.1, D-436, PROTOCOL §61.6).
   Aucun navigateur ne donne à une page un numéro du téléphone : tout tient à cet identifiant tiré au hasard, et il ne
     vivait que dans localStorage, qu'un navigateur à court de place efface. Un seul endroit restant suffit à le rendre.
   Contrat : globalThis.ArcadianDeviceId = { cookie(), find(), keep(id), forget() }.
     cookie() : l'identifiant du cookie, tout de suite, '' sinon. find() : promesse de l'identifiant d'un des endroits,
     '' quand aucun ne l'a, null quand un endroit n'a pas répondu (l'appelant attend, il n'en tire pas un neuf).
     keep(id) recopie partout ; forget() efface partout. localStorage reste à l'appelant (arcadian.device, avec le jeton).
   Invariants : l'identifiant ouvre un compte : jamais dans une adresse, un journal ni un message du relais. Le cookie est
     borné au chemin de la manette, pour ne pas partir avec chaque image du site ; aucune autre page ne le lit.
   Lu par : sdk/controller/controller.js, web/js/account-progress.js (effacement). Testé par :
     scripts/test-compte-telephone-manette.js. */
(() => {
  const ID = /^[0-9a-f]{32}$/
  const COOKIE = 'arcadian_tel'
  const COOKIE_PATH = '/c.html'
  // 400 jours : le plus long que Chrome accepte ; reposé à chaque visite.
  const COOKIE_S = 400 * 86400
  const DB = 'arcadian-telephone'
  const STORE = 'cle'
  const WAIT_MS = 3000
  const AGAIN_MS = 500

  function cookie() {
    try {
      const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=([0-9a-f]{32})(?:;|$)').exec(document.cookie)
      return m ? m[1] : ''
    } catch (err) { return '' }
  }
  function setCookie(id) {
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    try { document.cookie = COOKIE + '=' + id + '; Path=' + COOKIE_PATH + '; Max-Age=' + (id ? COOKIE_S : 0) + '; SameSite=Strict' + secure } catch (err) { /* cookies refusés : les autres endroits restent */ }
  }

  // Rend la valeur lue, undefined si la base est refusée (navigation privée), null si elle ne répond pas à temps.
  function withStore(mode, act) {
    return new Promise((resolve) => {
      let open
      const timer = setTimeout(() => resolve(null), WAIT_MS)
      const end = (v) => { clearTimeout(timer); resolve(v) }
      try { open = globalThis.indexedDB.open(DB, 1) } catch (err) { return end(undefined) }
      open.onupgradeneeded = () => open.result.createObjectStore(STORE)
      open.onerror = () => end(undefined)
      open.onsuccess = () => {
        const db = open.result
        try {
          const tx = db.transaction(STORE, mode)
          const req = act(tx.objectStore(STORE))
          tx.oncomplete = () => { db.close(); end(req.result) }
          tx.onerror = tx.onabort = () => { db.close(); end(undefined) }
        } catch (err) { db.close(); end(undefined) }
      }
    })
  }

  // L'une après l'autre : un effacement suivi d'une écriture ne doit jamais finir dans l'autre sens.
  let line = Promise.resolve()
  const next = (fn) => { line = line.then(fn, fn); return line }

  async function find() {
    const kept = cookie()
    if (kept) return kept
    if (!globalThis.indexedDB) return ''
    const look = () => next(() => withStore('readonly', (s) => s.get('id')))
    let v = await look()
    // NOTE 2026-12-25 : une seule erreur de la base passait pour « aucun compte » : un identifiant neuf remplaçait l'ancien
    //   pour toujours. Une base refusée (navigation privée) rend deux fois l'erreur, et le compte neuf n'attend guère.
    if (v === undefined) {
      await new Promise((resolve) => setTimeout(resolve, AGAIN_MS))
      v = await look()
    }
    if (v === null) return null
    return ID.test(String(v)) ? v : ''
  }
  function keep(id) {
    if (!ID.test(String(id))) return
    setCookie(id)
    next(() => withStore('readwrite', (s) => s.put(id, 'id')))
  }
  function forget() {
    setCookie('')
    return next(() => withStore('readwrite', (s) => s.delete('id')))
  }

  globalThis.ArcadianDeviceId = { cookie, find, keep, forget }
})()
