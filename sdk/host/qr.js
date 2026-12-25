/* Arcadian — générateur de QR code sans dépendance (ISO/IEC 18004).
   Mode octet, correction M, versions 1 à 10 : 213 octets au plus, largement assez pour un lien de salle ou d'événement.

   globalThis.ArcadianQR
     matrix(text)                   -> tableau de lignes sans marge ; row[x] = 1 pour un module sombre
     toCanvas(canvas, text, opts)   dessine le code ; opts = { scale = 8, margin = 4, dark = '#000000', light = '#ffffff' }
     toSVG(text, opts)              -> chaîne SVG ; opts = { margin = 4, dark, light }
     MAX_BYTES                      taille maximale du texte, en octets UTF-8

   matrix() lève une RangeError si le texte dépasse MAX_BYTES. */
(() => {
  const MAX_VERSION = 10

  // Par version, niveau M : [codewords de correction par bloc, blocs du groupe 1, données par bloc du groupe 1, blocs du groupe 2].
  // Un bloc du groupe 2 porte un codeword de données de plus qu'un bloc du groupe 1.
  const BLOCKS = [null, [10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0],
    [16, 4, 27, 0], [18, 4, 31, 0], [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1]]

  // Centres des motifs d'alignement, par version.
  const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]

  // Le compteur de caractères du mode octet passe de 8 à 16 bits à partir de la version 10.
  const countBits = (version) => (version < 10 ? 8 : 16)
  const dataCodewords = (version) => {
    const [, n1, k1, n2] = BLOCKS[version]
    return n1 * k1 + n2 * (k1 + 1)
  }
  const capacity = (version) => Math.floor((dataCodewords(version) * 8 - 4 - countBits(version)) / 8)
  const MAX_BYTES = capacity(MAX_VERSION)

  /* ---------- Corps de Galois GF(256), polynôme primitif x^8 + x^4 + x^3 + x^2 + 1 ---------- */

  const EXP = new Uint8Array(510)
  const LOG = new Uint8Array(256)
  for (let i = 0, v = 1; i < 255; i++) {
    EXP[i] = v
    EXP[i + 255] = v
    LOG[v] = i
    v <<= 1
    if (v & 0x100) v ^= 0x11d
  }
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0)

  // Polynôme générateur de Reed-Solomon de degré donné, coefficient dominant en tête.
  function generator(degree) {
    let g = [1]
    for (let i = 0; i < degree; i++) {
      const next = new Array(g.length + 1).fill(0)
      for (let j = 0; j < g.length; j++) {
        next[j] ^= g[j]
        next[j + 1] ^= mul(g[j], EXP[i])
      }
      g = next
    }
    return g
  }

  // Reste de la division du bloc par le polynôme générateur : ses codewords de correction.
  function correction(block, degree) {
    const g = generator(degree)
    const rem = new Array(degree).fill(0)
    for (const byte of block) {
      const factor = byte ^ rem.shift()
      rem.push(0)
      for (let i = 0; i < degree; i++) rem[i] ^= mul(g[i + 1], factor)
    }
    return rem
  }

  /* ---------- Du texte aux codewords ---------- */

  function pickVersion(length) {
    for (let version = 1; version <= MAX_VERSION; version++) if (length <= capacity(version)) return version
    throw new RangeError('Texte trop long pour un QR code Arcadian : ' + length + ' octets, ' + MAX_BYTES + ' au plus.')
  }

  function encodeData(bytes, version) {
    const total = dataCodewords(version)
    const bits = []
    const push = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1) }
    push(0b0100, 4)
    push(bytes.length, countBits(version))
    for (const byte of bytes) push(byte, 8)
    push(0, Math.min(4, total * 8 - bits.length))
    while (bits.length % 8) bits.push(0)
    const out = []
    for (let i = 0; i < bits.length; i += 8) {
      let value = 0
      for (let j = 0; j < 8; j++) value = (value << 1) | bits[i + j]
      out.push(value)
    }
    // Octets de bourrage imposés par la norme, en alternance.
    for (let pad = 0xec; out.length < total; pad ^= 0xec ^ 0x11) out.push(pad)
    return out
  }

  // Découpe en blocs, calcule la correction de chacun, puis entrelace : les lecteurs supportent ainsi une tache localisée.
  function interleave(data, version) {
    const [ecLength, n1, k1, n2] = BLOCKS[version]
    const blocks = []
    for (let b = 0, at = 0; b < n1 + n2; b++) {
      const size = k1 + (b < n1 ? 0 : 1)
      const chunk = data.slice(at, at + size)
      at += size
      blocks.push({ data: chunk, ec: correction(chunk, ecLength) })
    }
    const out = []
    for (let i = 0; i <= k1; i++) for (const block of blocks) if (i < block.data.length) out.push(block.data[i])
    for (let i = 0; i < ecLength; i++) for (const block of blocks) out.push(block.ec[i])
    return out
  }

  /* ---------- Matrice ---------- */

  // reserved[y][x] marque les modules de fonction : ni les données ni le masque n'y touchent.
  function blank(version) {
    const size = 17 + 4 * version
    const modules = Array.from({ length: size }, () => new Array(size).fill(0))
    const reserved = Array.from({ length: size }, () => new Array(size).fill(false))
    const set = (x, y, dark) => { modules[y][x] = dark ? 1 : 0; reserved[y][x] = true }

    // Repère d'angle 7 x 7 et son séparateur clair (anneau 4), rogné aux bords.
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy
        if (x < 0 || y < 0 || x >= size || y >= size) continue
        const ring = Math.max(Math.abs(dx), Math.abs(dy))
        set(x, y, ring !== 2 && ring !== 4)
      }
    }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4)
    for (let i = 8; i < size - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0) }

    const centers = ALIGN[version]
    const last = centers[centers.length - 1]
    for (const cy of centers) for (const cx of centers) {
      // Les trois positions qui recouvriraient un repère d'angle sont omises.
      if ((cx === 6 && cy === 6) || (cx === 6 && cy === last) || (cx === last && cy === 6)) continue
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }
    return { size, modules, reserved, set }
  }

  // Information de format : niveau M (00) + numéro de masque, protégés par un BCH(15,5), le tout masqué par 0x5412. Deux copies.
  function drawFormat(grid, mask) {
    const { size, set } = grid
    let rem = mask
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((mask << 10) | rem) ^ 0x5412
    const bit = (i) => ((bits >>> i) & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i))
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
    set(8, size - 8, true)
  }

  // Information de version, à partir de la version 7 : BCH(18,6), deux copies.
  function drawVersion(grid, version) {
    if (version < 7) return
    let rem = version
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1
      const a = grid.size - 11 + (i % 3), b = Math.floor(i / 3)
      grid.set(a, b, dark); grid.set(b, a, dark)
    }
  }

  // Parcours en zigzag par paires de colonnes depuis le coin bas droit ; la colonne 6 (synchronisation) est sautée.
  function placeData(grid, codewords) {
    const { size, modules, reserved } = grid
    let i = 0
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5
      const upward = ((right + 1) & 2) === 0
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j, y = upward ? size - 1 - vert : vert
          if (reserved[y][x] || i >= codewords.length * 8) continue
          modules[y][x] = (codewords[i >>> 3] >>> (7 - (i & 7))) & 1
          i++
        }
      }
    }
  }

  const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ]

  function applyMask(grid, mask) {
    const { size, modules, reserved } = grid
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!reserved[y][x] && MASKS[mask](x, y)) modules[y][x] ^= 1
  }

  // Note de lisibilité de la norme : plus elle est basse, mieux les lecteurs accrochent le code.
  function penalty(grid) {
    const { size, modules } = grid
    let score = 0
    const line = (get) => {
      // Règle 1 : suites de 5 modules identiques ou plus.
      let run = 1
      for (let i = 1; i <= size; i++) {
        if (i < size && get(i) === get(i - 1)) { run++; continue }
        if (run >= 5) score += run - 2
        run = 1
      }
      // Règle 3 : motif 1:1:3:1:1 bordé de 4 modules clairs, qu'un lecteur confondrait avec un repère d'angle.
      for (let i = 0; i + 11 <= size; i++) {
        let window = 0
        for (let j = 0; j < 11; j++) window = (window << 1) | get(i + j)
        if (window === 0b10111010000 || window === 0b00001011101) score += 40
      }
    }
    for (let k = 0; k < size; k++) { line((i) => modules[k][i]); line((i) => modules[i][k]) }
    let dark = 0
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const m = modules[y][x]
      dark += m
      // Règle 2 : blocs 2 x 2 unis.
      if (x + 1 < size && y + 1 < size && m === modules[y][x + 1] && m === modules[y + 1][x] && m === modules[y + 1][x + 1]) score += 3
    }
    // Règle 4 : écart à 50 % de modules sombres, par paliers de 5 %.
    return score + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10
  }

  function matrix(text) {
    const bytes = new TextEncoder().encode(String(text))
    const version = pickVersion(bytes.length)
    const codewords = interleave(encodeData(bytes, version), version)
    // Les huit masques donnent tous un code valide ; on garde le plus lisible.
    let best = null
    for (let mask = 0; mask < MASKS.length; mask++) {
      const grid = blank(version)
      drawFormat(grid, mask)
      drawVersion(grid, version)
      placeData(grid, codewords)
      applyMask(grid, mask)
      const score = penalty(grid)
      if (!best || score < best.score) best = { score, modules: grid.modules }
    }
    return best.modules
  }

  /* ---------- Rendu ---------- */

  // La marge claire de 4 modules fait partie de la norme : sans elle, beaucoup de téléphones ne détectent pas le code.
  const marginOf = (opts) => (Number.isFinite(opts.margin) ? Math.max(0, Math.floor(opts.margin)) : 4)

  function toCanvas(canvas, text, opts = {}) {
    const rows = matrix(text)
    const scale = Math.max(1, Math.floor(opts.scale || 8))
    const margin = marginOf(opts)
    const side = (rows.length + 2 * margin) * scale
    canvas.width = side
    canvas.height = side
    const c = canvas.getContext('2d')
    c.fillStyle = opts.light || '#ffffff'
    c.fillRect(0, 0, side, side)
    c.fillStyle = opts.dark || '#000000'
    rows.forEach((row, y) => row.forEach((dark, x) => {
      if (dark) c.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale)
    }))
    return canvas
  }

  function toSVG(text, opts = {}) {
    const rows = matrix(text)
    const margin = marginOf(opts)
    const side = rows.length + 2 * margin
    let path = ''
    rows.forEach((row, y) => {
      // Les modules sombres contigus d'une ligne sont fusionnés : aucun liseré clair entre deux modules à l'agrandissement.
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue
        let end = x
        while (end + 1 < row.length && row[end + 1]) end++
        const width = end - x + 1
        path += 'M' + (x + margin) + ' ' + (y + margin) + 'h' + width + 'v1h-' + width + 'z'
        x = end
      }
    })
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + side + ' ' + side + '" shape-rendering="crispEdges">'
      + '<rect width="' + side + '" height="' + side + '" fill="' + (opts.light || '#ffffff') + '"/>'
      + '<path d="' + path + '" fill="' + (opts.dark || '#000000') + '"/></svg>'
  }

  globalThis.ArcadianQR = { matrix, toCanvas, toSVG, MAX_BYTES }
})()
