/*
 * Rôle : surface de dessin logicielle qui trame l'image d'un jeu dans un tampon RGBA de 320 x 180, sans navigateur.
 * Contrat : PROTOCOL.md §8.4. Même interface que CanvasSurface de kernel.js (begin, end, offset, alpha, glow,
 *   clear, rect, frame, circle, ring, line, poly), plus pixels() qui rend le tampon (Uint8Array RGBA, 4 octets par pixel).
 *   Attache globalThis.ArcadianPixelSurface = { create() } ; aussi require() sous Node.
 * Invariants : pixel net, aucun lissage ; les formes tombent sur les mêmes pixels que CanvasSurface (mêmes tramages) ;
 *   aucune globale lue au moment du dessin, aucun accès réseau ni fichier : le module tourne aussi dans le contexte vm du jeu.
 * Testé par : scripts/test-shots.js (et, à travers les aperçus produits, scripts/make-shots.js).
 */
(function (root) {
  'use strict';

  var W = 320;
  var H = 180;
  // Marge hors écran encore tramée : couvre le décalage maximal du tremblement (même valeur que kernel.js).
  var RASTER_PAD = 16;
  var RASTER_MAX_R = 400;
  /*
   * NOTE 2026-11 : le halo du canvas (shadowBlur de 5 pixels) n'a pas d'équivalent exact sans flou. Il est
   * rendu ici par la forme élargie de GLOW_PAD pixels, peinte dessous une seule fois à GLOW_STRENGTH de
   * l'opacité courante : assez pour garder l'aspect néon, sans noyer les formes voisines.
   */
  var GLOW_PAD = 2;
  var GLOW_STRENGTH = 0.3;
  var WHITE = [255, 255, 255];

  // Couleurs déjà validées par le noyau ('#rrggbb') ; une valeur inattendue retombe sur le blanc, comme le noyau.
  var colorCache = Object.create(null);
  function parseColor(css) {
    var hit = colorCache[css];
    if (hit) return hit;
    var m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(String(css));
    var rgb = m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : WHITE;
    colorCache[css] = rgb;
    return rgb;
  }

  function create() {
    var buf = new Uint8Array(W * H * 4);
    var haloMask = new Uint8Array(W * H);
    var dx = 0;
    var dy = 0;
    var opacity = 1;
    var glowOn = false;

    // Le canvas du noyau naît noir et opaque (alpha: false) : même point de départ ici.
    for (var i = 3; i < buf.length; i += 4) buf[i] = 255;

    function blendPixel(index, rgb, k) {
      var o = index * 4;
      if (k >= 1) {
        buf[o] = rgb[0];
        buf[o + 1] = rgb[1];
        buf[o + 2] = rgb[2];
        return;
      }
      buf[o] = Math.round(rgb[0] * k + buf[o] * (1 - k));
      buf[o + 1] = Math.round(rgb[1] * k + buf[o + 1] * (1 - k));
      buf[o + 2] = Math.round(rgb[2] * k + buf[o + 2] * (1 - k));
    }

    // Segment horizontal en coordonnées d'écran, coupé aux bords.
    function fillSpan(x, y, w, rgb, k) {
      if (y < 0 || y >= H || k <= 0) return;
      var x0 = Math.max(0, x);
      var x1 = Math.min(W, x + w);
      for (var px = x0; px < x1; px++) blendPixel(y * W + px, rgb, k);
    }

    // Halo : chaque pixel de la forme élargie n'est peint qu'une fois, sinon les recouvrements se verraient.
    function paintHalo(spans, rgb) {
      haloMask.fill(0);
      var minY = H;
      var maxY = -1;
      spans.forEach(function (sp) {
        for (var y = Math.max(0, sp[1] - GLOW_PAD); y <= Math.min(H - 1, sp[1] + GLOW_PAD); y++) {
          var x0 = Math.max(0, sp[0] - GLOW_PAD);
          var x1 = Math.min(W - 1, sp[0] + sp[2] - 1 + GLOW_PAD);
          for (var x = x0; x <= x1; x++) haloMask[y * W + x] = 1;
          if (x1 >= x0) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
        }
      });
      for (var i = minY * W; i < (maxY + 1) * W; i++) {
        if (haloMask[i]) blendPixel(i, rgb, opacity * GLOW_STRENGTH);
      }
    }

    // Une forme = ses segments, décalés du tremblement ; le halo éventuel passe dessous.
    function drawShape(css, build) {
      var rgb = parseColor(css);
      var spans = [];
      build(function (x, y, w) { if (w > 0) spans.push([x + dx, y + dy, w]); });
      if (glowOn) paintHalo(spans, rgb);
      spans.forEach(function (sp) { fillSpan(sp[0], sp[1], sp[2], rgb, opacity); });
    }

    // Rangées d'un rectangle plein ; hors de la marge du tremblement, rien ne peut devenir visible.
    function rectRows(x, y, w, h, put) {
      var top = Math.max(y, -RASTER_PAD);
      var bottom = Math.min(y + h, H + RASTER_PAD);
      for (var row = top; row < bottom; row++) put(x, row, w);
    }

    return {
      begin: function () {
        glowOn = false;
        dx = 0;
        dy = 0;
        opacity = 1;
      },
      end: function () {},
      offset: function (x, y) {
        dx = Math.round(x);
        dy = Math.round(y);
      },
      alpha: function (v) { opacity = Math.max(0, Math.min(1, Number(v) || 0)); },
      glow: function (on) { glowOn = !!on; },
      // Ignore le tremblement et l'opacité, comme CanvasSurface : les bords découverts ne gardent rien de l'image précédente.
      clear: function (css) {
        var rgb = parseColor(css);
        for (var i = 0; i < W * H; i++) blendPixel(i, rgb, 1);
      },
      rect: function (x, y, w, h, css) {
        x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
        // fillRect du canvas accepte une largeur ou une hauteur négative : le rectangle part alors vers la gauche ou le haut.
        if (w < 0) { x += w; w = -w; }
        if (h < 0) { y += h; h = -h; }
        drawShape(css, function (put) { rectRows(x, y, w, h, put); });
      },
      frame: function (x, y, w, h, css) {
        x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
        if (w < 1 || h < 1) return;
        drawShape(css, function (put) {
          put(x, y, w);
          if (h > 1) put(x, y + h - 1, w);
          if (h > 2) {
            rectRows(x, y + 1, 1, h - 2, put);
            if (w > 1) rectRows(x + w - 1, y + 1, 1, h - 2, put);
          }
        });
      },
      circle: function (x, y, r, css) {
        x = Math.round(x); y = Math.round(y); r = Math.round(r);
        if (r < 0) return;
        drawShape(css, function (put) { rasterDisc(x, y, r, put); });
      },
      ring: function (x, y, r, css) {
        x = Math.round(x); y = Math.round(y); r = Math.round(r);
        if (r < 0) return;
        drawShape(css, function (put) { rasterRing(x, y, r, put); });
      },
      line: function (x1, y1, x2, y2, css) {
        x1 = Math.round(x1); y1 = Math.round(y1); x2 = Math.round(x2); y2 = Math.round(y2);
        drawShape(css, function (put) { rasterLine(x1, y1, x2, y2, put); });
      },
      poly: function (points, css) {
        drawShape(css, function (put) { rasterPoly(points, put); });
      },
      /*
       * PROTOCOL 11.1 : asset = { mode, w, h, data: { w, h, rgba } }, tel que cfg.assets le porte. Plus proche
       * voisin, comme imageSmoothingEnabled = false du canvas : un pixel art agrandi garde des bords nets. Le halo
       * ne s'applique pas aux images, l'opacité courante si.
       */
      image: function (asset, x, y, w, h, flipX) {
        var src = asset && asset.data && asset.data.rgba ? asset.data : asset;
        if (!src || !src.rgba || !(src.w > 0) || !(src.h > 0)) return;
        x = Math.round(x) + dx; y = Math.round(y) + dy; w = Math.round(w); h = Math.round(h);
        if (w < 1 || h < 1 || opacity <= 0) return;
        var rgb = [0, 0, 0];
        for (var py = Math.max(0, y); py < Math.min(H, y + h); py++) {
          var sy = Math.min(src.h - 1, Math.floor((py - y) * src.h / h));
          for (var px = Math.max(0, x); px < Math.min(W, x + w); px++) {
            var u = Math.min(src.w - 1, Math.floor((px - x) * src.w / w));
            var o = (sy * src.w + (flipX ? src.w - 1 - u : u)) * 4;
            var k = src.rgba[o + 3] / 255 * opacity;
            if (k <= 0) continue;
            rgb[0] = src.rgba[o]; rgb[1] = src.rgba[o + 1]; rgb[2] = src.rgba[o + 2];
            blendPixel(py * W + px, rgb, k);
          }
        }
      },
      pixels: function () { return buf; }
    };
  }

  /*
   * NOTE 2026-11 : ces quatre tramages recopient à l'identique rasterDisc, rasterRing, rasterLine et
   * rasterPoly de kernel.js, qui ne les exporte pas. Toute retouche là-bas se reporte ici, sinon les
   * aperçus du catalogue ne montreraient plus les mêmes pixels que l'écran hôte.
   */
  function rasterDisc(cx, cy, r, put) {
    r = Math.min(r, RASTER_MAX_R);
    // (r + 0,5)² arrondit le disque : avec r² seul, les petits rayons sortent en losange.
    var rr = (r + 0.5) * (r + 0.5);
    for (var dy = -r; dy <= r; dy++) {
      var y = cy + dy;
      if (y < -RASTER_PAD || y > H + RASTER_PAD) continue;
      var half = Math.floor(Math.sqrt(rr - dy * dy));
      put(cx - half, y, half * 2 + 1);
    }
  }

  function rasterRing(cx, cy, r, put) {
    r = Math.min(r, RASTER_MAX_R);
    var x = r;
    var y = 0;
    var err = 1 - r;
    while (x >= y) {
      // Les huit symétries se recouvrent sur les axes et les diagonales : chaque pixel n'est posé qu'une fois.
      put(cx + x, cy + y, 1);
      if (x !== 0) put(cx - x, cy + y, 1);
      if (y !== 0) {
        put(cx + x, cy - y, 1);
        if (x !== 0) put(cx - x, cy - y, 1);
      }
      if (x !== y) {
        put(cx + y, cy + x, 1);
        if (y !== 0) put(cx - y, cy + x, 1);
        if (x !== 0) {
          put(cx + y, cy - x, 1);
          if (y !== 0) put(cx - y, cy - x, 1);
        }
      }
      y++;
      if (err < 0) err += 2 * y + 1;
      else { x--; err += 2 * (y - x) + 1; }
    }
  }

  function rasterLine(x1, y1, x2, y2, put) {
    var dx = Math.abs(x2 - x1);
    var dy = Math.abs(y2 - y1);
    var sx = x1 < x2 ? 1 : -1;
    var sy = y1 < y2 ? 1 : -1;
    var err = dx - dy;
    // 1024 pas : plus que la diagonale de l'écran, et une coordonnée aberrante ne fige pas l'image.
    for (var i = 0; i < 1024; i++) {
      put(x1, y1, 1);
      if (x1 === x2 && y1 === y2) break;
      var e2 = err * 2;
      if (e2 > -dy) { err -= dy; x1 += sx; }
      if (e2 < dx) { err += dx; y1 += sy; }
    }
  }

  function rasterPoly(points, put) {
    var n = points.length;
    if (n < 3) return;
    var minY = Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < n; i++) {
      minY = Math.min(minY, points[i][1]);
      maxY = Math.max(maxY, points[i][1]);
    }
    var y0 = Math.max(-RASTER_PAD, Math.floor(minY));
    var y1 = Math.min(H + RASTER_PAD, Math.ceil(maxY));
    for (var y = y0; y < y1; y++) {
      // Échantillonnage au centre du pixel : règle pair-impair classique, sans double compte aux sommets.
      var yc = y + 0.5;
      var xs = [];
      for (var j = 0; j < n; j++) {
        var a = points[j];
        var b = points[(j + 1) % n];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) {
          xs.push(a[0] + (yc - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
      }
      xs.sort(function (p, q) { return p - q; });
      for (var k = 0; k + 1 < xs.length; k += 2) {
        var xa = Math.round(xs[k]);
        var xb = Math.round(xs[k + 1]);
        if (xb > xa) put(xa, y, xb - xa);
      }
    }
  }

  root.ArcadianPixelSurface = { W: W, H: H, create: create };
  // Sous Node (make-shots, tests) le fichier se charge aussi par require() ; sous vm, module n'existe pas.
  if (typeof module === 'object' && module && module.exports) module.exports = root.ArcadianPixelSurface;
})(typeof globalThis !== 'undefined' ? globalThis : this);
