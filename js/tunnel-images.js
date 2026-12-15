/* Arcadian — import d'images du tunnel de création (étape « images » de web/js/tunnel.js, page web/studio.html).
   Rôle : laisser le créateur ajouter jusqu'à huit images (fichier, photo du téléphone, glisser-déposer), les réduire
     DANS le navigateur en PNG (image d'origine ; pixel art ramené à la palette du jeu pour les seuls jeux d'avant la
     v1.7, selon les `modes` de l'étape, DEPRECATED 2026-11) et rendre la liste au moteur.
   Contrat : globalThis.ArcadianTunnelImages = { mount(container, { max, value, onChange(list) }) -> { destroy() } } ;
     list = [{ name, mode: 'pixel' | 'original', png, w, h, use }], png en base64 sans préfixe, `use` facultatif.
     Bornes : PROTOCOL.md §11.3 et §11.4 (8 images, 200 Ko, 64 × 64 en pixel, 256 × 256 d'origine), lues dans l'étape
     « images » d'ArcadianTunnel ; nom au format de SPEC.md §16 ; palette : ArcadianKernel.PALETTE (SPEC.md §7).
   Invariants : rien ne sort en taille d'origine (seul le PNG réduit entre dans la liste) ; une image au nom invalide
     ou en double reste affichée avec son erreur mais sort de la liste ; aucun réseau ; les URL d'aperçu sont libérées
     au retrait et à destroy().
   Testé par : vérifié à la main le 2026-11-13 (images fabriquées au canvas, 1440 et 390 px), puis dans studio.html ;
     aujourd'hui, largeur de /studio.html par la recette RC-8 de docs/RECETTES.md, dans Edge (NOTE 2026-12 : décision Q8, plus aucun navigateur automatisé). */
(function (root) {
  'use strict';

  /* Repli seulement : la source des bornes est l'étape « images » de tunnel.js (voir stepConfig). */
  const FALLBACK = { max: 8, modes: ['pixel', 'original'], limits: { pixel: 64, original: 256, bytes: 200000 }, nameFormat: '^[a-z0-9-]{2,16}$',
    uses: [{ id: 'heros', label: 'Héros' }, { id: 'logo', label: 'Logo' }, { id: 'decor', label: 'Décor' }, { id: 'objet', label: 'Objet' }] };
  const USE_MAX = 24;

  function stepConfig() {
    const T = root.ArcadianTunnel;
    const steps = T && T.steps ? (Array.isArray(T.steps) ? T.steps : Object.values(T.steps)) : [];
    const step = steps.find(function (s) { return s && s.kind === 'images'; }) || {};
    const limits = Object.assign({}, FALLBACK.limits, step.limits || {});
    /* NOTE 2026-11 : `modes` de l'étape, les traitements permis, le premier par défaut ; un seul, et la bascule
       disparaît. Le tunnel d'un jeu neuf (rendu plat) ne permet que 'original' ; sans `modes`, la bascule d'avant
       (« pixel art » d'abord), DEPRECATED 2026-11 : elle ne sert plus qu'aux jeux d'avant la v1.7. */
    const modes = (Array.isArray(step.modes) ? step.modes : []).filter(function (m) { return m === 'pixel' || m === 'original'; });
    return { max: step.max || FALLBACK.max, limits: limits, uses: step.uses || FALLBACK.uses,
      modes: modes.length ? modes : FALLBACK.modes, nameRe: new RegExp(step.nameFormat || FALLBACK.nameFormat) };
  }

  /* Palette du jeu en [r, g, b]. Sans noyau chargé, le pixel art garde ses couleurs mais reste réduit à 64 × 64. */
  function hexRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function paletteRgb() {
    const pal = root.ArcadianKernel && root.ArcadianKernel.PALETTE;
    return pal ? Object.keys(pal).map(function (k) { return hexRgb(pal[k]); }).filter(Boolean) : [];
  }
  /* Distance « redmean » : plus proche de l'œil qu'une distance RGB brute, pour un coût nul sur 64 × 64 pixels. */
  function nearest(pal, r, g, b) {
    let best = pal[0], bestD = Infinity;
    for (let i = 0; i < pal.length; i++) {
      const c = pal[i], rm = (r + c[0]) / 2, dr = r - c[0], dg = g - c[1], db = b - c[2];
      const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  /* SPEC.md §16 : minuscules, chiffres, tiret, 2 à 16 caractères. « Photo Été 2024.JPG » devient « photo-ete-2024 ». */
  function slugName(text) {
    return String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 16).replace(/-+$/, '');
  }
  function suggestName(fileName, taken) {
    let base = slugName(String(fileName || '').replace(/\.[^.]*$/, ''));
    if (base.length < 2) base = 'image';
    let name = base, n = 2;
    while (taken.indexOf(name) >= 0) {
      const suffix = '-' + n++;
      name = base.slice(0, 16 - suffix.length).replace(/-+$/, '') + suffix;
    }
    return name;
  }
  /* « héros » ou « Héros » redonnent l'identifiant `heros` que tunnel.js range en premier ; un autre texte reste libre. */
  function useId(text, uses) {
    const t = slugName(text);
    const hit = uses.find(function (u) { return u.id === t || slugName(u.label) === t; });
    return hit ? hit.id : String(text || '').trim().slice(0, USE_MAX);
  }
  function useLabel(id, uses) {
    const hit = uses.find(function (u) { return u.id === id; });
    return hit ? hit.label : String(id || '');
  }

  function blobBase64(blob) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result).replace(/^data:[^,]*,/, '')); };
      reader.onerror = function () { reject(reader.error || new Error('lecture')); };
      reader.readAsDataURL(blob);
    });
  }
  function base64Blob(b64) {
    const bin = atob(String(b64 || ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: 'image/png' });
  }

  /* Décodage : createImageBitmap suit l'orientation EXIF des photos de téléphone ; Image en repli. */
  function decode(blob) {
    if (typeof root.createImageBitmap === 'function') {
      return root.createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(function () { return decodeWithImage(blob); });
    }
    return decodeWithImage(blob);
  }
  function decodeWithImage(blob) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('illisible')); };
      img.src = url;
    });
  }
  function sizeOf(src) { return { w: src.naturalWidth || src.width, h: src.naturalHeight || src.height }; }
  function fit(w, h, side) {
    const k = Math.min(1, side / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    return { c: c, ctx: ctx };
  }
  /* Réduction par moitiés : un seul drawImage de 4 000 à 64 pixels crénelle sur certains navigateurs. */
  function drawReduced(src, w, h) {
    let cur = src, s = sizeOf(src);
    while (s.w >= w * 4 && s.h >= h * 4) {
      const half = canvasOf(Math.ceil(s.w / 2), Math.ceil(s.h / 2));
      half.ctx.drawImage(cur, 0, 0, half.c.width, half.c.height);
      cur = half.c; s = { w: half.c.width, h: half.c.height };
    }
    const out = canvasOf(w, h);
    out.ctx.drawImage(cur, 0, 0, w, h);
    return out;
  }
  /* Pixel art : alpha tout ou rien (l'écran du jeu n'a pas de demi-transparence), puis couleur la plus proche. */
  function quantize(ctx, w, h, pal) {
    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128) { px[i] = px[i + 1] = px[i + 2] = px[i + 3] = 0; continue; }
      const c = pal.length ? nearest(pal, px[i], px[i + 1], px[i + 2]) : [px[i], px[i + 1], px[i + 2]];
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
  }
  function toPng(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) { if (b) resolve(b); else reject(new Error('png')); }, 'image/png');
    });
  }
  /* Rend { blob, png, w, h, bytes } : réduit au côté permis par le mode, puis de 15 % de plus tant que le PNG dépasse
     la limite d'octets (une photo bruitée en 256 × 256 peut la frôler). */
  async function convert(src, mode, limits, pal) {
    const s = sizeOf(src);
    let side = mode === 'pixel' ? limits.pixel : limits.original;
    for (;;) {
      const size = fit(s.w, s.h, side);
      const out = drawReduced(src, size.w, size.h);
      if (mode === 'pixel') quantize(out.ctx, size.w, size.h, pal);
      const blob = await toPng(out.c);
      if (blob.size <= limits.bytes) return { blob: blob, png: await blobBase64(blob), w: size.w, h: size.h, bytes: blob.size };
      if (side <= 16) throw new Error('trop lourde');
      side = Math.floor(side * 0.85);
    }
  }
  /* Ko au sens du contrat (1 000 octets) : la limite de 200 000 octets s'affiche « 200 Ko ». Espace insécable avant
     l'unité, pour qu'une légende étroite ne la rejette pas seule à la ligne. */
  function kb(n) { return n < 1000 ? n + ' o' : (n / 1000).toFixed(n < 10000 ? 1 : 0).replace('.', ',') + ' Ko'; }
  function dims(s) { return s.w + ' × ' + s.h; }
  const NAME_HELP = 'Minuscules, chiffres et tirets, de 2 à 16 caractères : c’est le nom que le code du jeu utilise.';

  function preview(caption, cls, alt) {
    const fig = el('figure', cls);
    const box = el('div', 'ti-box');
    const img = el('img');
    img.alt = alt; img.decoding = 'async';
    box.append(img);
    const cap = el('figcaption', 'ti-cap', caption);
    fig.append(box, cap);
    return { fig: fig, img: img, cap: cap };
  }
  function labelled(text, input, id) {
    const label = el('label', 'ti-label', text);
    label.htmlFor = id; input.id = id;
    return label;
  }
  function modeButton(mode, text, item, on) {
    const b = el('button', 'ti-mode', text);
    b.type = 'button';
    b.addEventListener('click', function () { on.mode(item, mode); });
    return b;
  }
  /* Une carte par image : avant et après côte à côte, nom, usage, bascule de traitement, retrait. `on` porte les
     réactions de mount() : la carte ne connaît pas la liste. */
  function buildCard(item, view, on) {
    const id = view.uid + '-' + item.key;
    const li = el('li', 'ti-item');
    const pair = el('div', 'ti-pair');
    const before = preview('Avant', 'ti-shot', 'Ton image telle que tu l’as choisie');
    const after = preview('Dans le jeu', 'ti-shot ti-shot--after', 'Ton image telle que le jeu la dessinera');
    pair.append(before.fig, after.fig);
    const fields = el('div', 'ti-fields');
    const name = el('input', 'input ti-name');
    name.maxLength = 16; name.autocomplete = 'off'; name.spellcheck = false; name.autocapitalize = 'none';
    name.value = item.name;
    const nameHelp = el('p', 'ti-help', NAME_HELP);
    nameHelp.id = id + '-h'; name.setAttribute('aria-describedby', nameHelp.id);
    name.addEventListener('input', function () { on.name(item, name); });
    const use = el('input', 'input ti-use');
    /* Trois exemples suffisent : la liste complète déborde du champ à 390 px ; les autres viennent de la datalist. */
    use.maxLength = 24; use.placeholder = view.uses.slice(0, 3).map(function (u) { return u.label.toLowerCase(); }).join(', ') + '…';
    use.setAttribute('list', view.uid + '-uses'); use.value = useLabel(item.use, view.uses);
    use.addEventListener('input', function () { on.use(item, use.value); });
    /* Bascule de traitement seulement si l'étape en permet plusieurs (view.modes) ; sinon, rien à choisir. */
    const toggle = view.modes.length > 1;
    const modes = toggle ? el('div', 'ti-modes') : null;
    const pixel = toggle ? modeButton('pixel', 'Pixel art', item, on) : null;
    const original = toggle ? modeButton('original', 'Image d’origine', item, on) : null;
    if (toggle) {
      modes.setAttribute('role', 'group'); modes.setAttribute('aria-label', 'Traitement de l’image');
      modes.append(pixel, original);
    }
    const status = el('p', 'ti-status');
    status.setAttribute('aria-live', 'polite');
    const remove = el('button', 'btn btn--sm ti-remove', 'Retirer');
    remove.type = 'button';
    remove.addEventListener('click', function () { on.remove(item); });
    fields.append(labelled('Nom dans le jeu', name, id + '-n'), name, nameHelp,
      labelled('Ce qu’elle représente', use, id + '-u'), use);
    if (modes) fields.append(modes);
    fields.append(status, remove);
    li.append(pair, fields);
    item.ui = { li: li, before: before, after: after, name: name, nameHelp: nameHelp, pixel: pixel, original: original,
      status: status, remove: remove };
    return li;
  }
  function setSrc(img, url) { if (url && img.dataset.u !== url) { img.dataset.u = url; img.src = url; } }
  function paint(item) {
    const ui = item.ui;
    if (!ui) return;
    setSrc(ui.before.img, item.beforeUrl);
    if (item.size) ui.before.cap.textContent = 'Avant · ' + dims(item.size);
    ui.after.fig.classList.toggle('is-pixel', item.mode === 'pixel');
    ui.after.fig.classList.toggle('is-busy', !!item.busy);
    if (item.out) {
      setSrc(ui.after.img, item.afterUrl);
      ui.after.cap.textContent = 'Dans le jeu · ' + dims(item.out) + ' · ' + kb(item.out.bytes);
    }
    if (ui.pixel) ui.pixel.setAttribute('aria-pressed', String(item.mode === 'pixel'));
    if (ui.original) ui.original.setAttribute('aria-pressed', String(item.mode === 'original'));
    ui.status.textContent = item.busy ? 'Réduction en cours…' : item.error || '';
    ui.status.classList.toggle('is-error', !item.busy && !!item.error);
    ui.name.setAttribute('aria-invalid', String(!!item.nameError));
    ui.nameHelp.textContent = item.nameError || NAME_HELP;
    ui.nameHelp.classList.toggle('is-error', !!item.nameError);
    ui.remove.setAttribute('aria-label', 'Retirer l’image ' + (item.name || ''));
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  /* PNG rendu → fichier d'origine : revenir sur l'étape repart de l'original, pas d'une image déjà réduite. */
  const ORIGINALS = new Map();
  let uidSeq = 0;

  function mount(container, opts) {
    const o = opts || {};
    const cfg = stepConfig();
    const max = Math.max(1, Math.min(Number(o.max) || cfg.max, cfg.max));
    const pal = paletteRgb();
    const view = { uid: 'ti' + (++uidSeq), uses: cfg.uses, modes: cfg.modes };
    const items = [];
    let keySeq = 0, dead = false;
    const ui = buildShell(view, max);
    container.append(ui.wrap);

    function names(except) { return items.filter(function (it) { return it !== except; }).map(function (it) { return it.name; }); }
    function showError(text) { ui.error.textContent = text; ui.error.hidden = !text; }
    function refresh() {
      const seen = {};
      items.forEach(function (it) {
        it.nameError = cfg.nameRe.test(it.name) ? (seen[it.name] ? 'Ce nom est déjà pris par une autre image.' : '')
          : 'Entre 2 et 16 caractères : minuscules, chiffres et tirets.';
        seen[it.name] = true;
        paint(it);
      });
      ui.count.textContent = items.length + ' / ' + max + (max > 1 ? ' images' : ' image');
      ui.list.hidden = !items.length;
    }
    function emit() {
      refresh();
      if (typeof o.onChange !== 'function') return;
      o.onChange(items.filter(function (it) { return it.out && !it.busy && !it.nameError; }).map(function (it) {
        const img = { name: it.name, mode: it.mode, png: it.out.png, w: it.out.w, h: it.out.h };
        if (it.use) img.use = it.use;
        return img;
      }));
    }
    function forget(item) {
      [item.beforeUrl, item.afterUrl].forEach(function (u) { if (u) URL.revokeObjectURL(u); });
      if (item.source && item.source.close) item.source.close();
    }
    function drop(item) {
      const i = items.indexOf(item);
      if (i < 0) return;
      items.splice(i, 1);
      forget(item);
      if (item.ui) item.ui.li.remove();
    }
    async function reconvert(item) {
      const ticket = item.ticket = (item.ticket || 0) + 1;
      item.busy = true; item.error = ''; paint(item);
      try {
        const out = await convert(item.source, item.mode, cfg.limits, pal);
        if (dead || ticket !== item.ticket || items.indexOf(item) < 0) return;
        if (item.afterUrl) URL.revokeObjectURL(item.afterUrl);
        item.out = out; item.afterUrl = URL.createObjectURL(out.blob);
        if (item.file) ORIGINALS.set(out.png, item.file);
      } catch (err) {
        if (dead || ticket !== item.ticket) return;
        item.out = null;
        item.error = 'Impossible de la réduire sous ' + kb(cfg.limits.bytes) + ' : essaie une image plus simple.';
      }
      item.busy = false;
      emit();
    }
    /* `preset` : une image déjà rendue au moteur ; on l'affiche telle quelle, sans la rendre de nouveau. */
    async function addItem(file, fileName, preset) {
      const item = { key: ++keySeq, name: preset ? preset.name : suggestName(fileName, names()), use: preset ? preset.use || '' : '',
        mode: preset && cfg.modes.indexOf(preset.mode) >= 0 ? preset.mode : cfg.modes[0], busy: true, out: null, error: '', file: file };
      items.push(item);
      ui.list.append(buildCard(item, view, handlers));
      refresh();
      try {
        item.source = await decode(file);
        if (dead) return forget(item);
        item.size = sizeOf(item.source);
        item.beforeUrl = URL.createObjectURL(file);
        if (!preset) return reconvert(item);
        const blob = base64Blob(preset.png), size = item.size;
        item.out = { blob: blob, png: preset.png, w: preset.w || size.w, h: preset.h || size.h, bytes: blob.size };
        item.afterUrl = URL.createObjectURL(blob);
        item.busy = false;
        refresh();
      } catch (err) {
        if (dead) return;
        drop(item); refresh();
        showError('« ' + fileName + ' » est illisible : essaie une photo ou une image PNG, JPEG, GIF ou WebP.');
      }
    }
    const handlers = {
      /* Nettoyé à la frappe (accents, espaces) sans retirer le tiret final : on doit pouvoir taper « mon-chat ». */
      name: function (item, input) {
        const clean = input.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s_.]+/g, '-')
          .replace(/[^a-z0-9-]/g, '').slice(0, 16);
        if (clean !== input.value) input.value = clean;
        item.name = clean;
        emit();
      },
      use: function (item, text) { item.use = useId(text, cfg.uses); emit(); },
      mode: function (item, mode) {
        if (item.mode === mode) return;
        item.mode = mode; paint(item);
        if (item.source) reconvert(item);
      },
      remove: function (item) {
        const i = items.indexOf(item);
        drop(item); showError(''); emit();
        const next = items[i] || items[i - 1];
        (next && next.ui ? next.ui.remove : ui.pick).focus();
      }
    };
    function fullText() { return 'Tu as déjà ' + max + ' images, le maximum : retires-en une pour en ajouter une autre.'; }
    function addFiles(list) {
      const files = Array.prototype.slice.call(list || []);
      if (!files.length) return;
      const room = max - items.length;
      if (room <= 0) return showError(fullText());
      const notes = [], extra = files.length - room;
      if (extra > 0) notes.push(max + ' images au plus : ' + (extra > 1 ? extra + ' n’ont pas été ajoutées.' : 'une n’a pas été ajoutée.'));
      files.slice(0, room).forEach(function (file) {
        const isImage = /^image\//.test(file.type || '') || (!file.type && /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(file.name || ''));
        if (isImage) addItem(file, file.name, null);
        else notes.push('« ' + (file.name || 'Ce fichier') + ' » n’est pas une image.');
      });
      showError(notes.join(' '));
    }
    function openPicker(input) { if (items.length >= max) showError(fullText()); else input.click(); }
    function hasFiles(e) { const t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
    function over(e) { if (!hasFiles(e)) return; e.preventDefault(); ui.drop.classList.add('is-over'); }

    ui.pick.addEventListener('click', function () { openPicker(ui.files); });
    ui.shoot.addEventListener('click', function () { openPicker(ui.camera); });
    [ui.files, ui.camera].forEach(function (input) {
      input.addEventListener('change', function () { addFiles(input.files); input.value = ''; });
    });
    ui.drop.addEventListener('dragenter', over);
    ui.drop.addEventListener('dragover', over);
    ui.drop.addEventListener('dragleave', function (e) { if (!ui.drop.contains(e.relatedTarget)) ui.drop.classList.remove('is-over'); });
    ui.drop.addEventListener('drop', function (e) {
      e.preventDefault(); ui.drop.classList.remove('is-over');
      addFiles(e.dataTransfer && e.dataTransfer.files);
    });

    (Array.isArray(o.value) ? o.value : []).slice(0, max).forEach(function (v) {
      if (!v || typeof v.png !== 'string' || !v.png) return;
      let file;
      try { file = ORIGINALS.get(v.png) || base64Blob(v.png); } catch (err) { return; }
      addItem(file, v.name, v);
    });
    refresh();
    return { destroy: function () { dead = true; items.slice().forEach(drop); ui.wrap.remove(); } };
  }

  function fileInput(multiple, capture) {
    const input = el('input', 'ti-file');
    input.type = 'file'; input.accept = 'image/*'; input.multiple = multiple; input.hidden = true; input.tabIndex = -1;
    if (capture) input.setAttribute('capture', capture);
    return input;
  }
  /* Le bouton « Prendre une photo » n'a de sens que sur un écran tactile : ailleurs, `capture` ouvre le même sélecteur. */
  function buildShell(view, max) {
    const wrap = el('div', 'ti');
    const zone = el('div', 'ti-drop');
    const touch = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
    const title = el('p', 'ti-drop__title', touch ? 'Ajoute tes images' : 'Glisse tes images ici');
    const actions = el('div', 'ti-drop__actions');
    const pick = el('button', 'btn btn--primary btn--sm', touch ? 'Choisir des images' : 'Ou choisis des fichiers');
    pick.type = 'button';
    const shoot = el('button', 'btn btn--sm', 'Prendre une photo');
    shoot.type = 'button'; shoot.hidden = !touch;
    actions.append(pick, shoot);
    const hint = el('p', 'ti-hint', 'PNG, JPEG, GIF ou WebP, ' + max + ' au plus. Elles sont réduites ici même : rien ne part en taille d’origine.');
    const files = fileInput(true, ''), camera = fileInput(false, 'environment');
    zone.append(title, actions, hint, files, camera);
    const error = el('p', 'ti-error');
    error.setAttribute('role', 'alert'); error.hidden = true;
    const count = el('p', 'ti-count');
    count.setAttribute('aria-live', 'polite');
    const list = el('ul', 'ti-list');
    const uses = el('datalist');
    uses.id = view.uid + '-uses';
    view.uses.forEach(function (u) { const opt = el('option'); opt.value = u.label; uses.append(opt); });
    wrap.append(zone, error, count, list, uses);
    return { wrap: wrap, drop: zone, pick: pick, shoot: shoot, files: files, camera: camera, error: error, count: count, list: list };
  }

  root.ArcadianTunnelImages = { mount: mount };
})(globalThis);
