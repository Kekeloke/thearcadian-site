/*
   Rôle : « Mot de passe » dans les réglages de la page du compte, pour un joueur connecté par un nom de compte et un mot de
     passe (2.14.0, demande D-401, PROTOCOL §88) ; un joueur Google n'en a pas, la rubrique lui reste cachée.
   Contrat : window.ArcadianPassword = { start({ call, name, renew }), hide() }, appelé par account-progress.js, qui prête son appel
     authentifié et range le jeton neuf. PUT /api/players/me/password { current, password } → { ok: true, token } ; 403 BAD_CURRENT_PASSWORD.
   Invariants : aucun mot de passe n'est gardé, journalisé ni affiché ; les deux champs se vident dès que le serveur a
     répondu oui ; le serveur seul juge du mot de passe actuel et de la longueur.
   Testé par : scripts/test-compte-page.js.
*/
(() => {
  const MIN = 10
  const $ = (id) => document.getElementById(id)
  let tools = null
  let wired = false

  function say(message, kind, field) {
    const box = $('acct-pass-status')
    box.textContent = message
    box.className = 'notice' + (kind ? ' notice--' + kind : '')
    box.hidden = !message
    for (const id of ['acct-pass-now', 'acct-pass-new']) $(id).toggleAttribute('aria-invalid', id === field)
    if (field) $(field).focus()
  }

  async function submit(event) {
    event.preventDefault()
    const now = $('acct-pass-now')
    const next = $('acct-pass-new')
    if (!now.value) return say('Indique ton mot de passe actuel.', 'error', 'acct-pass-now')
    if ([...next.value].length < MIN) return say('Choisis un mot de passe d’au moins ' + MIN + ' caractères.', 'error', 'acct-pass-new')
    const save = $('acct-pass-save')
    save.disabled = true
    say('Changement…')
    try {
      const done = await tools.call('PUT', '/players/me/password', { current: now.value, password: next.value })
      tools.renew(done && done.token)
      now.value = next.value = ''
      say('Mot de passe changé. Tes autres appareils devront se reconnecter.', 'ok')
    } catch (err) {
      say(err.message, 'error', err.data && err.data.error === 'BAD_CURRENT_PASSWORD' ? 'acct-pass-now' : undefined)
    } finally {
      save.disabled = false
    }
  }

  function start(given) {
    tools = given
    // Le gestionnaire de mots de passe range le nouveau sous ce nom ; sans lui, il en ouvrirait une seconde fiche.
    $('acct-pass-login').value = given.name || ''
    $('acct-pass').hidden = false
    if (wired) return
    wired = true
    $('acct-pass-form').addEventListener('submit', submit)
  }

  window.ArcadianPassword = { start, hide: () => { $('acct-pass').hidden = true } }
})()
