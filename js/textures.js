import * as THREE from 'three';
import { rng, fbmTile, clamp } from './util.js';

export const LAY = { genoss: 0, stuck: 1, gelb: 2, rot: 3, alt: 4, modern: 5, office: 6, back: 7, putz: 8, ziegel: 9, dach: 10, blech: 11, halle: 12 };
const NL = 13;
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
const css = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

// Malt Farbe (c), Hoehe (h) und Material (m: R=toenbar, G=rauh, B=Metall) gleichzeitig
class Painter {
  constructor(S, k) {
    this.S = S; this.k = k;
    this.c = canvas(S).getContext('2d', { willReadFrequently: true });
    this.h = canvas(S).getContext('2d', { willReadFrequently: true });
    this.m = canvas(S).getContext('2d', { willReadFrequently: true });
    for (const x of [this.c, this.h, this.m]) x.scale(S / 1024, S / 1024);
  }
  r(x, y, w, h, col, z, tint = 0, rough = 220, metal = 0) {
    if (col) { this.c.fillStyle = col; this.c.fillRect(x, y, w, h); }
    if (z != null) { this.h.fillStyle = css(z, z, z); this.h.fillRect(x, y, w, h); }
    this.m.fillStyle = css(tint, rough, metal); this.m.fillRect(x, y, w, h);
  }
  path(f, col, z, tint = 0, rough = 220, metal = 0) {
    for (const [c, s] of [[this.c, col], [this.h, css(z, z, z)], [this.m, css(tint, rough, metal)]]) { c.fillStyle = s; c.beginPath(); f(c); c.fill(); }
  }
}
const W = 1024, B = 256;
function bricks(p, x0, y0, w, h, base, vary, mortar, tint, R, bw = 22, bh = 7.1) {
  p.r(x0, y0, w, h, mortar, 100, tint, 235);
  const rows = Math.round(h / bh); bh = h / rows;
  for (let j = 0; j < rows; j++) for (let i = -1; i <= w / bw; i++) {
    const xx = x0 + i * bw + (j % 2) * bw / 2, a = Math.max(xx, x0), b = Math.min(xx + bw - 1.5, x0 + w); if (b <= a) continue;
    const v = (R() - .5) * vary, d = R() < .07 ? -28 : 0;
    p.r(a, y0 + j * bh, b - a, bh - 1.4, css(base[0] + v + d, base[1] + v * .8 + d, base[2] + v * .6 + d), 122 + R() * 10, tint, 205);
  }
}
function windowPane(p, x, y, w, h, R, o = {}) {
  const fr = o.frame || '#e9e6dd', cz = 70, t = o.t || 7;
  // Laibung mit Schatten
  p.r(x - 3, y - 3, w + 6, h + 6, css(58, 52, 46), 74, 0, 230);
  p.r(x, y, w, h, fr, 88, 0, 120);
  const cols = o.cols || 2, split = o.split == null ? .3 : o.split;
  const cell = (cx, cy, cw, ch) => {
    const g = p.c.createLinearGradient(0, cy, 0, cy + ch), dark = R() * 14;
    g.addColorStop(0, css(62 + dark, 76 + dark, 88 + dark)); g.addColorStop(.55, css(34 + dark, 42 + dark, 50 + dark)); g.addColorStop(1, css(46, 52, 56));
    p.r(cx, cy, cw, ch, null, 66, 0, 22, 150); p.c.fillStyle = g; p.c.fillRect(cx, cy, cw, ch);
  };
  const cw = (w - t * (cols + 1)) / cols, sh = split ? (h - 3 * t) * split : 0;
  const cur = R(), cc = R() < .6 ? [226, 222, 210] : [196, 178, 150];
  for (let i = 0; i < cols; i++) {
    const cx = x + t + i * (cw + t);
    if (split) cell(cx, y + t, cw, sh);
    const y2 = y + t + (split ? sh + t : 0), h2 = y + h - t - y2; cell(cx, y2, cw, h2);
    // Gardinen hinter Glas
    if (cur < .5) { p.c.fillStyle = css(cc[0], cc[1], cc[2], .42); if (i === 0) p.c.fillRect(cx, y2, cw * .55, h2); else p.c.fillRect(cx + cw * .45, y2, cw * .55, h2); p.c.fillStyle = 'rgba(0,0,0,.12)'; for (let q = 0; q < cw; q += 6) p.c.fillRect(cx + q, y2, 2, h2); }
    else if (cur < .68) { p.c.fillStyle = css(cc[0], cc[1], cc[2], .5); p.c.fillRect(cx, y2 + h2 * .45, cw, h2 * .55); }
    if (o.gridY) for (let q = 1; q < o.gridY; q++) p.r(cx, y2 + h2 * q / o.gridY - 2, cw, 4, fr, 84, 0, 120);
  }
  // Schatten oben/links auf Glas
  p.c.fillStyle = 'rgba(0,0,0,.4)'; p.c.fillRect(x, y, w, 9); p.c.fillStyle = 'rgba(0,0,0,.22)'; p.c.fillRect(x, y, 6, h);
}
const flowers = (p, x, y, w, R) => { for (let i = 0; i < w / 5; i++) { p.c.fillStyle = R() < .55 ? css(60 + R() * 40, 95 + R() * 40, 40) : R.pick(['#c8324a', '#e0703a', '#d8d0e8', '#b84a9a']); p.c.beginPath(); p.c.arc(x + R() * w, y - R() * 13, 3 + R() * 3, 0, 7); p.c.fill(); } p.r(x, y - 3, w, 9, '#7a4a34', 170, 0, 200); };

function grime(p, amt, R) { // Regenfahnen und Flecken
  const c = p.c; for (let i = 0; i < 70 * amt; i++) { const x = R() * W, y = R() * W, h = 20 + R() * 130, w = 2 + R() * 10; const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, `rgba(40,34,28,${.10 * amt})`); g.addColorStop(1, 'rgba(40,34,28,0)'); c.fillStyle = g; c.fillRect(x, y, w, h); }
}
function plasterBase(p, col, R, tint = 255) { p.r(0, 0, W, W, css(...col), 128, tint, 228); }

function drawLayer(l, p) {
  const R = rng(l * 77 + 5), c = p.c;
  const each = f => { for (let r = 0; r < 4; r++) for (let b = 0; b < 4; b++) f(b * B, r * B, r, b); };
  if (l === LAY.genoss) { // Genossenschaft um den Johannesplatz
    plasterBase(p, [236, 232, 224], R);
    p.r(0, 206, W, 50, '#a59d90', 142, 90, 235); // Sockel
    each((x, y, r, b) => {
      const w = 92, h = 118, X = x + 82, Y = y + (r === 0 ? 44 : 62);
      p.r(X - 13, Y - 13, w + 26, h + 26, '#f1efe8', 150, 0, 215);
      windowPane(p, X, Y, w, h, R, { cols: 2, split: .3, gridY: 2, t: 5, frame: r === 3 && b === 1 ? '#6c5140' : '#e4e8e0' });
      p.r(X - 16, Y + h + 9, w + 32, 7, '#cfcabd', 190, 0, 190);
      if (r === 0) { p.r(X + 14, y + 218, 62, 22, '#3a3835', 80, 0, 220); for (let i = 0; i < 6; i++) p.r(X + 17 + i * 10, y + 218, 3, 22, '#77726a', 110, 0, 120, 120); }
    });
    grime(p, .8, R);
  } else if (l === LAY.stuck) { // Gruenderzeit mit Stuck
    plasterBase(p, [238, 233, 224], R);
    for (let j = 0; j < 7; j++) p.r(0, 14 + j * 30, W, 3, css(186, 178, 166), 96, 160, 235); // Quaderputz EG
    for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) p.r(i * 64 + (j % 2) * 32, 14 + j * 30, 3, 30, css(190, 182, 170), 98, 160, 235);
    p.r(0, 214, W, 42, '#8d857a', 150, 60, 235);
    each((x, y, r, b) => {
      const w = 86, h = r === 0 ? 142 : r === 3 ? 134 : 152, X = x + 85, Y = y + (r === 0 ? 40 : r === 3 ? 70 : 62), st = '#f3efe6';
      if (r > 0) {
        p.r(X - 18, Y - 10, 16, h + 20, st, 158, 60, 215); p.r(X + w + 2, Y - 10, 16, h + 20, st, 158, 60, 215);
        p.r(X - 20, Y - 22, w + 40, 16, st, 166, 60, 215);
        if (r === 1) { p.path(q => { q.moveTo(X - 30, Y - 24); q.lineTo(X + w / 2, Y - 56); q.lineTo(X + w + 30, Y - 24); }, st, 200, 60); p.path(q => { q.moveTo(X - 10, Y - 29); q.lineTo(X + w / 2, Y - 47); q.lineTo(X + w + 10, Y - 29); }, '#d8d1c2', 150, 80); }
        else if (r === 2) { p.r(X - 28, Y - 36, w + 56, 12, st, 200, 60, 210); p.r(X - 22, Y - 25, w + 44, 5, '#c9c1b0', 170, 60); }
        p.path(q => { q.rect(X + w / 2 - 9, Y - 24, 18, 22); }, st, 185, 60);
        p.r(X - 24, Y + h + 2, w + 48, 10, st, 195, 60, 200); p.r(X - 14, Y + h + 12, 10, 14, '#ded6c6', 175, 60); p.r(X + w + 4, Y + h + 12, 10, 14, '#ded6c6', 175, 60);
        c.fillStyle = 'rgba(30,24,18,.28)'; c.fillRect(X - 22, Y + h + 12, w + 44, 5); c.fillRect(X - 26, Y - 24, w + 52, 4);
      } else { p.r(X - 6, Y - 20, w + 12, 20, '#ded7c8', 160, 120); for (let i = 0; i < 5; i++) p.r(X - 4 + i * 20, Y - 20, 2, 18, '#a9a192', 100, 120); }
      windowPane(p, X, Y, w, h, R, { cols: 2, split: .3, frame: R() < .25 ? '#5b4636' : '#eeebe4' });
      if (r > 0 && R() < .22) flowers(p, X + 2, Y + h, w - 4, R);
    });
    for (const y of [256, 768]) { p.r(0, y, W, 12, '#efe9dc', 190, 80); p.r(0, y + 12, W, 4, '#aaa090', 110, 120); }
    grime(p, 1, R);
  } else if (l === LAY.gelb || l === LAY.rot) { // Klinkerfassaden
    const yel = l === LAY.gelb, st = yel ? '#cdb894' : '#d9ccb2', bs = yel ? [198, 158, 98] : [150, 74, 54];
    bricks(p, 0, 256, W, 768, bs, 34, yel ? '#a38b66' : '#8f7a6c', 40, R);
    p.r(0, 0, W, 256, yel ? '#b9a27c' : '#c2b195', 128, 60, 230);
    for (let j = 0; j < 7; j++) p.r(0, 12 + j * 30, W, 4, 'rgba(70,52,34,.55)', 92, 40);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) p.r(i * 85.3 + (j % 2) * 42, 12 + j * 30, 4, 30, 'rgba(70,52,34,.45)', 94, 40);
    p.r(0, 212, W, 44, '#6e6458', 150, 20);
    each((x, y, r, b) => {
      const w = 88, h = r === 0 ? 146 : 150, X = x + 84, Y = y + (r === 0 ? 36 : 64);
      if (r > 0) {
        for (let q = 0; q < 6; q++) { const ww = q % 2 ? 14 : 22; p.r(X - ww, Y - 8 + q * 28, ww, 27, st, 165, 30, 215); p.r(X + w, Y - 8 + q * 28, ww, 27, st, 165, 30, 215); }
        if (r === 1) p.path(q => { q.moveTo(X - 24, Y - 8); q.quadraticCurveTo(X + w / 2, Y - 66, X + w + 24, Y - 8); }, st, 185, 30); else p.r(X - 24, Y - 30, w + 48, 22, st, 180, 30, 210);
        p.path(q => { q.moveTo(X + w / 2 - 8, Y - 32); q.lineTo(X + w / 2 + 8, Y - 32); q.lineTo(X + w / 2 + 5, Y - 4); q.lineTo(X + w / 2 - 5, Y - 4); }, '#bfae8e', 205, 30);
        p.r(X - 26, Y + h, w + 52, 11, st, 195, 30, 200); c.fillStyle = 'rgba(20,14,10,.33)'; c.fillRect(X - 24, Y + h + 11, w + 48, 6); c.fillRect(X - 24, Y - 9, w + 48, 4);
        if (r === 2) p.r(x, y + 246, B, 10, st, 170, 30);
      } else p.r(X - 5, Y - 16, w + 10, 16, st, 165, 40);
      windowPane(p, X, Y, w, h, R, { cols: 2, split: .3, frame: yel ? '#e8e3d6' : R() < .5 ? '#46362c' : '#e8e3d6' });
      if (r > 0 && R() < .18) flowers(p, X + 2, Y + h, w - 4, R);
    });
    p.r(0, 256, W, 13, st, 190, 30); c.fillStyle = 'rgba(20,14,10,.35)'; c.fillRect(0, 269, W, 6); grime(p, 1.2, R);
  } else if (l === LAY.alt) { // unsaniert
    p.r(0, 0, W, W, css(150, 138, 120), 128, 120, 238);
    const F = fbmTile(256, 91, 5, 5), im = c.getImageData(0, 0, p.S, p.S), hh = p.h.getImageData(0, 0, p.S, p.S), q = p.S;
    for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) {
      const v = F[((y * 256 / q) & 255) * 256 + ((x * 256 / q) & 255)], i = (y * q + x) * 4, X = x * 1024 / q, Y = y * 1024 / q, e = v - .56;
      let k = .72 + v * .55; im.data[i] *= k; im.data[i + 1] *= k * .985; im.data[i + 2] *= k * .95;
      if (e > 0) { const row = Math.floor(Y / 7.1), m = (X + (row % 2) * 11) % 22 < 1.8 || Y % 7.1 < 1.4, n = ((row * 13 + Math.floor((X + (row % 2) * 11) / 22) * 29) % 17) - 8; const a = m ? [132, 118, 102] : [146 + n * 2, 82 + n, 60 + n]; const d = e < .012 ? .6 : 1; im.data[i] = a[0] * d; im.data[i + 1] = a[1] * d; im.data[i + 2] = a[2] * d; hh.data[i] = hh.data[i + 1] = hh.data[i + 2] = m ? 80 : 98; }
    }
    c.putImageData(im, 0, 0); p.h.putImageData(hh, 0, 0);
    p.r(0, 216, W, 40, 'rgba(70,62,54,.8)', 145, 0, 240);
    each((x, y, r, b) => {
      const w = 86, h = 146, X = x + 85, Y = y + (r === 0 ? 44 : 66), st = css(148 + R() * 14, 136 + R() * 10, 116);
      if (r > 0) { p.r(X - 16, Y - 14, w + 32, h + 26, st, 155, 30, 235); p.r(X - 24, Y - 30, w + 48, 16, st, 185, 30, 230); p.r(X - 22, Y + h + 2, w + 44, 11, st, 188, 30, 230); c.fillStyle = 'rgba(20,14,10,.4)'; c.fillRect(X - 20, Y + h + 13, w + 40, 8); }
      if (R() < .22) { p.r(X, Y, w, h, '#8a7350', 92, 0, 235); for (let i = 0; i < 6; i++) p.r(X, Y + i * h / 6, w, 2, '#4a3c28', 80); p.r(X + 8, Y, 10, h, '#77623f', 110); }
      else windowPane(p, X, Y, w, h, R, { cols: 2, split: .3, frame: '#8d8474' });
      if (r === 0) { c.save(); c.globalAlpha = .75; c.lineWidth = 5; c.strokeStyle = ['#3f6f96', '#3a3a3a', '#8d3b55', '#497a52'][b]; c.beginPath(); c.moveTo(x + 6, y + 190); for (let i = 0; i < 6; i++) c.quadraticCurveTo(x + 10 + i * 12, y + 140 + R() * 20, x + 18 + i * 10, y + 175 + R() * 25); c.stroke(); c.restore(); }
    }); grime(p, 2.4, R);
  } else if (l === LAY.modern) { // 50er/60er Zeile Merseburger
    plasterBase(p, [234, 229, 216], R); p.r(0, 210, W, 46, '#9d968a', 145, 60);
    each((x, y, r, b) => {
      const bal = b === 2, w = bal ? 120 : 128, h = 116, X = x + (B - w) / 2, Y = y + (r === 0 ? 58 : 66);
      p.r(X - 8, Y - 8, w + 16, h + 16, '#f2efe6', 142, 0, 215);
      windowPane(p, X, Y, w, h, R, { cols: b === 1 ? 2 : 3, split: 0, t: 6, frame: '#f0efec' });
      p.r(X - 10, Y + h + 5, w + 20, 6, '#b7b1a6', 180, 0, 150);
    });
    p.r(0, 254, W, 4, '#c9c3b4', 110, 160); grime(p, .7, R);
  } else if (l === LAY.office) {
    p.r(0, 0, W, W, '#c3b9a6', 140, 160, 200);
    for (let i = 0; i < 16; i++) p.r(0, i * 64, W, 2, '#8d8474', 110, 80); for (let i = 0; i < 8; i++) p.r(i * 128, 0, 2, W, '#8d8474', 110, 80);
    each((x, y, r) => { const w = 176, h = r === 0 ? 190 : 156, X = x + 40, Y = y + (r === 0 ? 40 : 50); windowPane(p, X, Y, w, h, R, { cols: 2, split: 0, t: 7, frame: '#3b4046' }); }); grime(p, .4, R);
  } else if (l === LAY.back) {
    plasterBase(p, [226, 220, 208], R); p.r(0, 214, W, 42, '#97908a', 140, 100);
    each((x, y, r, b) => { const sm = b === 3, w = sm ? 56 : 88, h = sm ? 84 : 122, X = x + (B - w) / 2, Y = y + 68; windowPane(p, X, Y, w, h, R, { cols: sm ? 1 : 2, split: sm ? 0 : .28, t: 6 }); p.r(X - 5, Y + h + 2, w + 10, 6, '#b5afa4', 170, 0, 150); if (b === 0) { p.r(x + 10, y, 9, B, '#8b8d8c', 200, 0, 110, 160); } });
    grime(p, 1.6, R);
  } else if (l === LAY.putz) { plasterBase(p, [230, 225, 214], R); grime(p, 1.5, R); }
  else if (l === LAY.ziegel) { bricks(p, 0, 0, W, W, [158, 80, 58], 40, '#8d7768', 120, R, 32, 10.7); grime(p, 1, R); }
  else if (l === LAY.dach) { // Biberschwanz, 1 Kachel = 4 m
    p.r(0, 0, W, W, '#4a3a34', 40, 0, 230);
    for (let j = 0; j < 32; j++) for (let i = -1; i < 24; i++) { const w = W / 24, x = i * w + (j % 2) * w / 2, y = j * 32, v = R() * 46 - 23, dk = R() < .08 ? -34 : 0; p.path(q => { q.moveTo(x + 1, y); q.lineTo(x + w - 1, y); q.lineTo(x + w - 1, y + 28); q.quadraticCurveTo(x + w / 2, y + 41, x + 1, y + 28); }, css(196 + v + dk, 188 + v + dk, 182 + v + dk), 120 + (j % 2) * 8 + R() * 22, 255, 205); c.fillStyle = 'rgba(0,0,0,.24)'; c.fillRect(x, y, w, 5); }
    grime(p, 1.4, R);
  } else if (l === LAY.blech) { // Bitumen/Schiefer
    p.r(0, 0, W, W, '#a8a7a5', 120, 255, 205); for (let i = 0; i < 8; i++) { p.r(i * 128, 0, 5, W, '#8d8c8a', 175, 255, 190); } grime(p, 1.6, R);
  } else if (l === LAY.halle) {
    bricks(p, 0, 0, W, W, [146, 82, 62], 30, '#85756a', 90, R);
    each((x, y, r, b) => { if (r === 0) { p.r(x + 24, y + 30, 208, 226, '#6d7b80', 95, 120, 150, 60); for (let i = 0; i < 10; i++) p.r(x + 24, y + 34 + i * 22, 208, 3, '#4e5a5e', 70, 60); } else { windowPane(p, x + 48, y + 74, 160, 116, R, { cols: 4, split: .33, t: 5, frame: '#5b625f' }); p.r(x + 40, y + 60, 176, 13, '#a07058', 160); } }); grime(p, 1.8, R);
  }
}
export function normalFrom(hd, S, str) { // hd: RGBA-Hoehe
  const o = new Uint8Array(S * S * 4), H = (x, y) => hd[(((y + S) % S) * S + (x + S) % S) * 4];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * str, dy = (H(x, y + 1) - H(x, y - 1)) * str, l = 1 / Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    o[i] = (-dx * l * .5 + .5) * 255; o[i + 1] = (-dy * l * .5 + .5) * 255; o[i + 2] = (l * .5 + .5) * 255; o[i + 3] = 255;
  } return o;
}
const half = (cv, S) => { const c = canvas(S).getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, S, S); return c.getImageData(0, 0, S, S).data; };
export async function facadeArrays(S, tick) {
  const S2 = S / 2, col = new Uint8Array(S * S * 4 * NL), nor = new Uint8Array(S2 * S2 * 4 * NL), orm = new Uint8Array(S2 * S2 * 4 * NL);
  const grain = fbmTile(256, 3, 32, 2), blot = fbmTile(256, 8, 3, 5);
  for (let l = 0; l < NL; l++) {
    const p = new Painter(S); drawLayer(l, p);
    const d = p.c.getImageData(0, 0, S, S).data, m = half(p.m.canvas, S2);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, mi = ((y >> 1) * S2 + (x >> 1)) * 4; if (m[mi + 1] < 60) continue;
      const k = .9 + grain[(y & 255) * 256 + (x & 255)] * .16 + (blot[((y * 256 / S) & 255) * 256 + ((x * 256 / S) & 255)] - .48) * .3;
      d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
    }
    col.set(d, l * S * S * 4); nor.set(normalFrom(half(p.h.canvas, S2), S2, .018), l * S2 * S2 * 4); orm.set(m, l * S2 * S2 * 4);
    if (tick) await tick(l / NL);
  }
  const mk = (d, s, srgb) => { const t = new THREE.DataArrayTexture(d, s, s, NL); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { col: mk(col, S, true), nor: mk(nor, S2), orm: mk(orm, S2) };
}
// Bodenbelaege: Farbe + Normalen
export function groundTex(kind, S = 512) {
  const R = rng(kind.length * 31 + kind.charCodeAt(0)), c = canvas(S).getContext('2d', { willReadFrequently: true }), h = canvas(S).getContext('2d', { willReadFrequently: true });
  const put = (x, y, w, hh, col, z) => { for (const ox of [0, -S]) { c.fillStyle = col; c.fillRect(x + ox, y, w, hh); h.fillStyle = css(z, z, z); h.fillRect(x + ox, y, w, hh); } };
  let str = .02, noise = .2;
  if (kind === 'sett') { // Grosspflaster, 2 m Kachel
    put(0, 0, S, S, '#4a453f', 60); const n = 13, s = S / n; str = .03;
    for (let j = 0; j < n; j++) { let x = R() * s; const end = x + S; while (x < end - 6) { let w = s * R.range(.85, 1.45); if (end - x - w < s * .6) w = end - x; const g = R() * 34 - 16, t = R() * 9 - 4;
      for (const ox of [0, -S]) for (const [k, q] of [[c, css(122 + g + t, 116 + g, 109 + g - t)], [h, css(165 + R() * 25, 0, 0)]]) { k.fillStyle = k === h ? css(170, 170, 170) : q; k.beginPath(); k.roundRect(x + ox + 2, j * s + 2, w - 4, s - 4, 7); k.fill(); k.fillStyle = k === h ? css(205, 205, 205) : 'rgba(255,250,240,.07)'; k.beginPath(); k.roundRect(x + ox + 7, j * s + 6, w - 14, s - 13, 6); k.fill(); }
      x += w; } }
  } else if (kind === 'walk') { // Granitplatten mit Mosaikstreifen, 3 m
    put(0, 0, S, S, '#6f6a62', 90); const n = 32, s = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const g = R() * 36 - 18; put(i * s + R(), j * s + R(), s - 2.4, s - 2.4, css(140 + g, 134 + g, 125 + g), 140 + R() * 26); }
    
    noise = .1; str = .016;
  } else if (kind === 'asph') { put(0, 0, S, S, '#6f6d6a', 128); for (let i = 0; i < 9000; i++) { const g = R() * 60; c.fillStyle = css(84 + g, 82 + g, 79 + g, .55); c.fillRect(R() * S, R() * S, 1.6, 1.6); h.fillStyle = css(100 + g, 100 + g, 100 + g); h.fillRect(R() * S, R() * S, 2, 2); }
    for (let i = 0; i < 5; i++) { c.strokeStyle = 'rgba(28,28,28,.55)'; c.lineWidth = 2.4; c.beginPath(); let x = R() * S, y = R() * S; c.moveTo(x, y); for (let k = 0; k < 9; k++) { x += R() * 50 - 25; y += R() * 40 - 12; c.lineTo(x, y); } c.stroke(); } str = .008; noise = .14;
  } else if (kind === 'grass') { put(0, 0, S, S, '#4d6330', 110); for (let i = 0; i < 26000; i++) { const g = R() * 50 - 15, x = R() * S, y = R() * S, w = R() < .12; c.strokeStyle = w ? css(142 + g, 128 + g, 74, .6) : css(78 + g, 104 + g, 42 + g * .5, .65); c.lineWidth = 1.1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + R() * 8 - 4, y - 3 - R() * 8); c.stroke(); if (i % 3 === 0) { h.fillStyle = css(80 + R() * 130, 0, 0); h.fillRect(x, y, 2, 3); } } str = .012; noise = .1;
  } else { put(0, 0, S, S, '#8d7b60', 120); for (let i = 0; i < 14000; i++) { const g = R() * 60 - 30; c.fillStyle = css(148 + g, 131 + g, 106 + g, .6); const x = R() * S, y = R() * S, r = R() * 2.4; c.fillRect(x, y, r, r); h.fillStyle = css(110 + g * 2, 0, 0); h.fillRect(x, y, r, r); } str = .01; noise = .08; }
  const d = c.getImageData(0, 0, S, S), F = fbmTile(S, 21 + kind.length, 4, 5);
  for (let i = 0; i < S * S; i++) { const k = 1 + (F[i] - .48) * noise * 2; d.data[i * 4] *= k; d.data[i * 4 + 1] *= k; d.data[i * 4 + 2] *= k; } c.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
  const nt = new THREE.DataTexture(normalFrom(h.getImageData(0, 0, S, S).data, S, str), S, S);
  for (const q of [t, nt]) { q.wrapS = q.wrapT = THREE.RepeatWrapping; q.generateMipmaps = true; q.minFilter = THREE.LinearMipmapLinearFilter; q.magFilter = THREE.LinearFilter; q.anisotropy = 8; q.needsUpdate = true; }
  return { map: t, nor: nt };
}
export function canvasTex(cv, o = {}) { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; Object.assign(t, o); return t; }
// Text-Atlas: gibt uv-Rechtecke zurueck
export function textAtlas(items, cw, ch, W, draw) {
  const cols = Math.floor(W / cw), rows = Math.ceil(items.length / cols), H = THREE.MathUtils.ceilPowerOfTwo(rows * ch), cv = canvas(W, H), c = cv.getContext('2d'), m = new Map();
  items.forEach((s, i) => { const x = (i % cols) * cw, y = Math.floor(i / cols) * ch; c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, cw, ch); c.clip(); draw(c, s, cw, ch, i); c.restore(); m.set(s, [x / W, 1 - (y + ch) / H, (x + cw) / W, 1 - y / H]); });
  return { tex: canvasTex(cv), uv: m };
}
export function doorAtlas() { // 8 Haustueren, je 256x512
  const cv = canvas(2048, 512), c = cv.getContext('2d'), R = rng(12);
  const cols = [[74, 50, 34], [52, 66, 52], [96, 62, 38], [44, 52, 66], [110, 44, 36], [60, 44, 36], [84, 92, 88], [120, 84, 52]];
  for (let i = 0; i < 8; i++) { const x = i * 256, [r, g, b] = cols[i], sh = (k, a = 1) => css(r * k, g * k, b * k, a);
    c.fillStyle = '#cfc6b4'; c.fillRect(x, 0, 256, 512); c.fillStyle = '#2b241e'; c.fillRect(x + 22, 22, 212, 490); c.fillStyle = sh(1); c.fillRect(x + 28, 28, 200, 484);
    c.fillStyle = '#39454c'; c.fillRect(x + 42, 42, 172, 72); c.fillStyle = 'rgba(200,220,230,.22)'; c.fillRect(x + 42, 42, 172, 26); c.fillStyle = sh(1.15); for (const q of [84, 127, 170]) c.fillRect(x + q - 3, 42, 6, 72); c.fillStyle = sh(1.3); c.fillRect(x + 28, 118, 200, 12);
    const single = i > 5;
    for (const s of single ? [0] : [0, 1]) { const dx = x + 32 + s * 97, dw = single ? 192 : 94; c.fillStyle = sh(.92); c.fillRect(dx, 134, dw, 378); c.fillStyle = '#323d43'; c.fillRect(dx + 14, 152, dw - 28, 138); c.fillStyle = 'rgba(210,225,235,.2)'; c.beginPath(); c.moveTo(dx + 14, 152); c.lineTo(dx + dw - 14, 152); c.lineTo(dx + 14, 240); c.fill();
      c.strokeStyle = sh(.55); c.lineWidth = 3; for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(dx + 14 + k * (dw - 28) / 4, 152); c.lineTo(dx + 14 + k * (dw - 28) / 4, 290); c.stroke(); }
      for (const [yy, hh] of [[306, 60], [380, 104]]) { c.fillStyle = sh(.6); c.fillRect(dx + 12, yy, dw - 24, hh); c.fillStyle = sh(1.25); c.fillRect(dx + 16, yy + 4, dw - 32, hh - 8); c.fillStyle = sh(1); c.fillRect(dx + 21, yy + 9, dw - 42, hh - 18); } }
    c.fillStyle = '#17130f'; if (!single) c.fillRect(x + 126, 134, 4, 378); c.fillStyle = '#c9a75a'; c.fillRect(x + 134, 300, 7, 34);
    for (let k = 0; k < 160; k++) { c.fillStyle = `rgba(0,0,0,${R() * .1})`; c.fillRect(x + 28 + R() * 200, 28 + R() * 460, 1.5, 20 + R() * 50); }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + 22, 22, 212, 12); c.fillStyle = 'rgba(60,50,40,.4)'; c.fillRect(x + 28, 486, 200, 26);
  } return canvasTex(cv);
}
export function leafTex() {
  const S = 512, cv = canvas(S), c = cv.getContext('2d'), R = rng(4);
  c.clearRect(0, 0, S, S); c.strokeStyle = '#5c4d38'; c.lineWidth = 5; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(256, 256); const a = R() * 7; c.quadraticCurveTo(256 + Math.cos(a) * 90, 256 + Math.sin(a) * 90, 256 + Math.cos(a + .4) * 190, 256 + Math.sin(a + .4) * 190); c.stroke(); }
  for (let i = 0; i < 420; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 222, x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r, s = 13 + R() * 13, g = R() * 60 - 25; c.save(); c.translate(x, y); c.rotate(R() * 6.3); c.fillStyle = css(84 + g, 108 + g, 46 + g * .5); c.beginPath(); for (let k = 0; k < 10; k++) { const q = k / 10 * 6.283, rr = k % 2 ? s * .52 : s * (k === 5 ? .7 : 1); c.lineTo(Math.cos(q) * rr, Math.sin(q) * rr); } c.fill(); c.strokeStyle = css(150 + g, 170 + g, 90, .5); c.lineWidth = 1; c.beginPath(); c.moveTo(-s * .6, 0); c.lineTo(s * .8, 0); c.stroke(); c.restore(); }
  const d = c.getImageData(0, 0, S, S); for (let i = 0; i < S * S * 4; i += 4) if (d.data[i + 3] < 8) { d.data[i] = 84; d.data[i + 1] = 108; d.data[i + 2] = 46; } // Randfarbe gegen Saeume
  const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), S, S); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function barkTex() { // Platanenrinde
  const S = 256, F = fbmTile(S, 44, 6, 4), G = fbmTile(S, 45, 12, 3), d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { const v = F[i], g = .85 + G[i] * .35, a = v > .56 ? [176, 168, 138] : v > .47 ? [138, 130, 100] : [104, 94, 74]; d[i * 4] = clamp(a[0] * g, 0, 255); d[i * 4 + 1] = clamp(a[1] * g, 0, 255); d[i * 4 + 2] = clamp(a[2] * g, 0, 255); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
