import * as THREE from 'three';
import { MAP } from '../data/map.js';
import { rng, clamp, smooth, fbmTile } from './util.js';
import { LAY, facadeArrays, groundTex, canvas, canvasTex, textAtlas, doorAtlas, leafTex, barkTex } from './textures.js';
import { GB, cityMaterial } from './geo.js';
import { Grid } from './collide.js';
import { buildChurch } from './church.js';

const [X0, X1, Z0, Z1] = MAP.bounds, WX = X1 - X0, WZ = Z1 - Z0, CH = 130;
export const KERB = .12;
const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const pts = f => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const PUTZ = { genoss: ['#e6d6b2', '#dccaa8', '#ecdca0', '#d9c6a6', '#e8d9b8'], stuck: ['#efe3c4', '#e2cfa6', '#d9dcc6', '#e9d2b8', '#cfd6d6', '#e8c79c', '#efe9da', '#d8b89a', '#c9d2ba', '#e6b98e'], modern: ['#f0dda0', '#ead3b0', '#f1ead8', '#e2c9a4', '#d6dad4'], back: ['#d2c6b0', '#c4b8a4', '#dccfb4', '#b9b0a2', '#d8c8a2'] };
const DACH = ['#b2543a', '#a64a34', '#bb6246', '#8f4433'], DUNKEL = ['#5b5552', '#4d4a4a', '#6a5a52', '#7c4a3c'];

export class City {
  constructor(low) { this.low = low; this.group = new THREE.Group(); this.grid = new Grid(); this.map = MAP; this.R = rng(1893); this.anim = []; this.far = []; }
  async build(tick) {
    await tick(.02, 'Klinker werden gebrannt …'); this.A = await facadeArrays(this.low ? 512 : 1024, p => tick(.02 + p * .5));
    this.mat = cityMaterial(this.A);
    await tick(.55, 'Kopfsteinpflaster wird verlegt …'); this.masks(); this.ground(); await tick(.66); this.kerbs(); this.markings();
    await tick(.72, 'Häuser werden gebaut …'); this.buildings(); await tick(.84, 'Die Johanneskirche läutet …'); buildChurch(this); this.signs();
    await tick(.9, 'Platanen werden gepflanzt …'); this.trees(); this.props(); this.graph(); await tick(.95);
  }
  chunk(x, z) { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); this.ch ??= new Map(); if (!this.ch.has(k)) this.ch.set(k, new GB()); return this.ch.get(k); }
  detail(x, z) { const k = Math.floor(x / 65) + ',' + Math.floor(z / 65); this.dt ??= new Map(); if (!this.dt.has(k)) this.dt.set(k, new GB()); return this.dt.get(k); }
  // ---------- Bodenkarten
  masks() {
    const N = this.nx = WX * 2, M = this.nz = WZ * 2, sd = this.sd = new Float32Array(N * M).fill(9), sf = this.sf = new Uint8Array(N * M);
    this.roads = MAP.roads.map(r => ({ n: r[0], c: r[1], w: r[1] === 'r' ? (r[4] ? 7.2 : 8.4) : r[1] === 't' ? 8.6 : r[2], s: r[3], o: r[4], p: pts(r[5]) }));
    for (const r of this.roads) { if (r.c === 's') continue; const hw = r.w / 2, R = hw + 8;
      for (let i = 0; i + 1 < r.p.length; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
        const x0 = Math.max(0, ((Math.min(ax, bx) - R - X0) * 2) | 0), x1 = Math.min(N - 1, ((Math.max(ax, bx) + R - X0) * 2) | 0), z0 = Math.max(0, ((Math.min(az, bz) - R - Z0) * 2) | 0), z1 = Math.min(M - 1, ((Math.max(az, bz) + R - Z0) * 2) | 0);
        for (let j = z0; j <= z1; j++) for (let q = x0; q <= x1; q++) { const x = X0 + (q + .5) / 2, z = Z0 + (j + .5) / 2, t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - hw, k = j * N + q; if (d < sd[k]) { sd[k] = d; sf[k] = r.s === 1 ? 255 : 0; } } } }
    const H = new Uint16Array(N * M * 2); for (let i = 0; i < N * M; i++) { H[i * 2] = THREE.DataUtils.toHalfFloat(sd[i]); H[i * 2 + 1] = THREE.DataUtils.toHalfFloat(sf[i] / 255); }
    const t = this.sdT = new THREE.DataTexture(H, N, M, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const cv = canvas(N, M), c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, N, M); c.scale(2, 2); c.translate(-X0, -Z0);
    const poly = (p, col) => { c.fillStyle = col; c.beginPath(); for (const [x, z] of p) c.lineTo(x, z); c.fill(); }, line = (p, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.beginPath(); for (const [x, z] of p) c.lineTo(x, z); c.stroke(); };
    for (const [k, f] of MAP.areas) if (k === 'g') poly(pts(f), '#f00'); for (const [k, f] of MAP.areas) if (k !== 'g') poly(pts(f), k === 'a' ? '#00f' : '#0f0');
    for (const f of MAP.paths) line(pts(f), 1.9, '#0f0'); for (const r of this.roads) if (r.c === 's') line(r.p, r.w, '#00f'); for (const f of MAP.rails) line(pts(f), 3, '#0f0');
    this.upT = new THREE.CanvasTexture(cv); this.upT.flipY = false; this.upT.generateMipmaps = false; this.upT.minFilter = THREE.LinearFilter;
  }
  sdf(x, z) { const q = ((x - X0) * 2) | 0, j = ((z - Z0) * 2) | 0; return q < 0 || j < 0 || q >= this.nx || j >= this.nz ? 9 : this.sd[j * this.nx + q]; }
  sett(x, z) { const q = ((x - X0) * 2) | 0, j = ((z - Z0) * 2) | 0; return q >= 0 && j >= 0 && q < this.nx && j < this.nz && this.sd[j * this.nx + q] < .5 && this.sf[j * this.nx + q] > 0; }
  groundY(x, z) { return KERB * smooth(-.25, .1, this.sdf(x, z)); }
  ground() {
    { const S = 256, a = fbmTile(S, 31, 4, 6), d = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.max(0, Math.min(255, (a[i] - .48) * 420 + 128)); d[i * 4 + 3] = 255; } const t = this.bigT = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; }
    const T = {}; for (const k of ['sett', 'asph', 'walk', 'grass', 'kies']) T[k] = groundTex(k, this.low ? 256 : 512);
    const mk = (up) => { const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
      m.onBeforeCompile = s => { const U = s.uniforms, add = (k, v) => U[k] = { value: v }; add('sdT', this.sdT); add('upT', this.upT); add('bigT', this.bigT); for (const k in T) { add(k + 'C', T[k].map); add(k + 'N', T[k].nor); }
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 wP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwP=position.xz;');
        const uv = `(wP-vec2(${X0}.,${Z0}.))/vec2(${WX}.,${WZ}.)`;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 wP; uniform sampler2D sdT,upT,bigT,${up ? 'walkC,walkN,grassC,grassN,kiesC,kiesN,asphC' : 'settC,settN,asphC,asphN'}; vec3 gN; float gR;`)
          .replace('#include <color_fragment>', up ? `vec2 g=${uv}; float sd=texture2D(sdT,g).r; if(sd<0.) discard; vec4 u=texture2D(upT,g);
            float big=texture2D(bigT,wP/83.).r*.6+texture2D(bigT,wP.yx/23.).r*.4; vec2 r2=vec2(wP.x*.8-wP.y*.6,wP.x*.6+wP.y*.8); vec3 w=texture2D(walkC,wP/2.6).rgb*mix(.88,1.08,big), gr=mix(texture2D(grassC,wP/3.3).rgb,texture2D(grassC,r2/7.1).rgb,.45)*mix(vec3(.72,.74,.7),vec3(1.22,1.12,.95),big), k=texture2D(kiesC,wP/2.4).rgb, a=texture2D(asphC,wP/5.).rgb;
            float slab=step(.75,sd)*step(sd,2.25); vec2 sq=fract(vec2((sd-.75)/1.5,(wP.x*.73+wP.y*.68)/1.02)); float jn=smoothstep(0.,.02,sq.x)*smoothstep(0.,.02,sq.y); vec3 sl=vec3(.40,.38,.35)*mix(.86,1.1,texture2D(bigT,wP/5.).r)*mix(.55,1.,jn); w=mix(w,sl,slab);
            float yard=smoothstep(3.9,4.5,sd); vec3 yc=mix(k*mix(.8,1.05,big),gr,smoothstep(.47,.6,big+texture2D(bigT,wP/7.).r*.25-.12)); vec3 c=mix(w,yc,yard); float rg=smoothstep(.4,.6,u.r); c=mix(c,gr,rg); float gk=smoothstep(.35,.6,u.g); c=mix(c,k,gk); float as=smoothstep(.35,.6,u.b); c=mix(c,a,as);
            c*=mix(.78,1.,smoothstep(.1,.5,sd)); diffuseColor.rgb=c; float gw=max(rg,yard*.5)*(1.-gk)*(1.-as); vec3 nw=texture2D(walkN,wP/3.).xyz*2.-1.,ng=texture2D(grassN,wP/3.3).xyz*2.-1.; gN=mix(nw,ng,gw); gR=.92;`
            : `vec2 g=${uv}; vec4 sv=texture2D(sdT,g); if(sv.r>.4) discard; float st=smoothstep(.4,.6,sv.g); vec3 a=texture2D(asphC,wP/5.).rgb, s=texture2D(settC,wP/2.1).rgb; float big=texture2D(bigT,wP/71.).r*.6+texture2D(bigT,wP.yx/13.).r*.4;
            vec3 c=mix(a*.92,s*.95,st)*mix(.82,1.12,big); c*=mix(.62,1.,smoothstep(0.,.55,-sv.r)); diffuseColor.rgb=c; gN=mix(texture2D(asphN,wP/5.).xyz,texture2D(settN,wP/2.1).xyz,st)*2.-1.; gR=mix(.9,.7,st);`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
          .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN.x,gN.z,gN.y,0.)).xyz);'); }; m.customProgramCacheKey = () => 'g' + up; return m; };
    const mesh = (y, m) => { const g = new THREE.PlaneGeometry(WX, WZ).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, y, (Z0 + Z1) / 2), o = new THREE.Mesh(g, m); o.receiveShadow = true; o.matrixAutoUpdate = false; this.group.add(o); return o; };
    mesh(0, mk(false)); mesh(KERB, mk(true));
    const far = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2).translate(0, -.3, 0), new THREE.MeshStandardMaterial({ color: '#8b8a76', roughness: 1 })); this.group.add(far); this.gt = T;
  }
  kerbs() { // Bordsteine entlang der Hoehenlinie sdf=0
    const col = hex('#b9b3a8'), S = 2, N = this.nx, sd = this.sd;
    for (let j = 0; j + S < this.nz; j += S) for (let i = 0; i + S < N; i += S) {
      const a = sd[j * N + i], b = sd[j * N + i + S], c = sd[(j + S) * N + i + S], d = sd[(j + S) * N + i]; const m = (a > 0) | (b > 0) << 1 | (c > 0) << 2 | (d > 0) << 3; if (!m || m === 15) continue;
      const x = X0 + (i + .5) / 2, z = Z0 + (j + .5) / 2, s = S / 2, e = [() => [x + s * a / (a - b), z], () => [x + s, z + s * b / (b - c)], () => [x + s * d / (d - c), z + s], () => [x, z + s * a / (a - d)]];
      const L = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] }[m];
      for (const [p, q] of L) { let A = e[p](), B = e[q](); const l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < .02) continue; let nx = (B[1] - A[1]) / l, nz = -(B[0] - A[0]) / l; if (this.sdf((A[0] + B[0]) / 2 + nx * .6, (A[1] + B[1]) / 2 + nz * .6) > 0) { [A, B] = [B, A]; nx = -nx; nz = -nz; }
        const g = this.chunk(x, z), y = KERB + .012; g.plain(A[0], A[1], B[0], B[1], 0, y, LAY.putz, col, 1.5); g.quad([A[0], y, A[1]], [A[0] - nx * .15, y, A[1] - nz * .15], [B[0] - nx * .15, y, B[1] - nz * .15], [B[0], y, B[1]], [0, 0], [.1, 0], [.1, .5], [0, .5], LAY.putz, col); } }
  }
  strip(out, p, off, w, y, dash) { // Band entlang Polylinie
    let acc = 0; for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .01) continue; const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx; const step = dash ? .5 : Math.min(L, 3);
      for (let s = 0; s < L - .001; s += step) { const e = Math.min(L, s + step); if (dash && (acc + s) % (dash * 2) > dash) continue; const f = (t, o) => { const x = ax + dx * t + nx * o, z = az + dz * t + nz * o; return [x, (typeof y === 'function' ? y(x, z) : y), z]; }; const a = f(s, off - w / 2), b = f(e, off - w / 2), c = f(e, off + w / 2), d = f(s, off + w / 2); out.push(...a, ...c, ...b, ...a, ...d, ...c); } acc += L; }
  }
  flat(arr, mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const n = new Float32Array(arr.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.group.add(m); return m; }
  markings() {
    const w = [], r = []; for (const q of this.roads) { if (q.c === 'p' || q.c === 'S' || (q.c === 't' && !q.o)) { this.strip(w, q.p, 0, .13, .014, 3); if (q.c === 'p') { this.strip(w, q.p, q.w / 2 - .3, .14, .014); this.strip(w, q.p, -q.w / 2 + .3, .14, .014); } } }
    this.flat(w, new THREE.MeshStandardMaterial({ color: '#d8d6cd', roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.rails = MAP.rails.map(pts); const gy = (x, z) => this.groundY(x, z) + .018; for (const p of this.rails) { this.strip(r, p, .7175, .07, gy); this.strip(r, p, -.7175, .07, gy); }
    this.flat(r, new THREE.MeshStandardMaterial({ color: '#8f9294', roughness: .28, metalness: .9, polygonOffset: true, polygonOffsetFactor: -2 }));
  }
  // ---------- Haeuser
  style(b, i, R) {
    const [, e, k, lv] = b, front = e.includes(2), st = this.bStreet[i] ?? '';
    if (k === 'G') return ['halle', 'flat', 2.7, 2.7]; if (k === 'I') return ['halle', 'flat', 4.4, 3.8]; if (k === 'O') return ['office', 'flat', 4, 3.5]; if (k === 'S' || k === 'R') return [R() < .5 ? 'modern' : 'office', 'flat', 4, 3.6];
    if (k === 'H') return ['genoss', 'gable', 3, 2.8]; if (!front) return ['back', b[5] === 'gabled' ? 'gable' : 'flat', 3, 3];
    if (/Johannesplatz|Johanneskirche|Reger|Haydn|Beethoven|Bruckner|Schütz|Zachow|Lutherplatz|Froberger/.test(st)) return ['genoss', 'gable', 3.2, 3];
    if (b[5] === 'flat' && lv >= 4 && R() < .6) return ['modern', 'flat', 3.2, 2.95]; if (/Merseburger/.test(st) && lv >= 5) return ['modern', 'gable', 3.3, 3];
    const q = R(); return q < .47 ? ['stuck', 'mansard', 4, 3.55] : q < .68 ? ['gelb', 'mansard', 4, 3.55] : q < .85 ? ['rot', 'mansard', 4, 3.55] : q < .93 ? ['alt', 'mansard', 4, 3.5] : ['modern', 'gable', 3.3, 3];
  }
  buildings() {
    this.bStreet = {}; for (const a of MAP.addr) this.bStreet[a[6]] = MAP.streets[a[0]];
    const B = this.b = MAP.b.map((b, i) => { const R = rng(i + 11), [s, roof, g, f] = this.style(b, i, R), lv = b[3]; const eave = b[6] ? b[6] * .8 : lv <= 1 ? g : g + (lv - 1) * f; return { i, p: pts(b[0]), e: b[1], k: b[2], lv, s, roof, g, f, eave, R, st: this.bStreet[i] }; });
    // Reihen am Johannesplatz einheitlich
    this.bays = B.map(b => b.p.map((a, j) => { const c = b.p[(j + 1) % b.p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); return L < 1.9 ? 0 : Math.max(1, Math.round(L / (b.s === 'office' ? 3.6 : b.s === 'halle' ? 3.4 : 2.75))); }));
    for (const b of B) if (b.k !== 'C') this.house(b, B);
  }
  house(b, B) {
    const { p, e, R, s, g, f, eave, lv } = b, n = p.length, cx = p.reduce((a, q) => a + q[0], 0) / n, cz = p.reduce((a, q) => a + q[1], 0) / n, G = this.chunk(cx, cz), white = [1, 1, 1];
    const L = LAY[s], pal = PUTZ[s] || PUTZ.back, tint = hex(s === 'genoss' && /Johannesplatz/.test(b.st) ? '#dcc7a2' : s === 'genoss' && /Johanneskirche/.test(b.st) ? '#ecdca0' : R.pick(pal)), back = hex(R.pick(PUTZ.back)), v0 = R.int(0, 3); b.tint = tint;
    if (L === LAY.gelb || L === LAY.rot || s === 'halle' || s === 'alt') tint.fill(.92 + R() * .1);
    const strip = (l, a, c, y0, y1, bays, r, col, o) => G.wall(a[0], a[1], c[0], c[1], y0, y1, o / 4, (o + bays) / 4, r / 4 + .0015, (r + 1) / 4 - .0015, l, col);
    for (let j = 0; j < n; j++) {
      const a = p[j], c = p[(j + 1) % n], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < .05) continue; const nx = (c[1] - a[1]) / len, nz = -(c[0] - a[0]) / len;
      if (e[j] >= 100) { const nb = B[e[j] - 100]; if (nb && nb.eave < eave - .3) G.plain(a[0], a[1], c[0], c[1], Math.max(0, nb.eave), eave, LAY.putz, back); continue; }
      this.grid.seg(a[0], a[1], c[0], c[1]); const bays = this.bays[b.i][j], fr = e[j] === 2, l = fr || s === 'genoss' || s === 'office' || s === 'halle' || s === 'modern' ? L : LAY.back, col = l === LAY.back ? back : tint;
      if (!bays) { G.plain(a[0], a[1], c[0], c[1], 0, eave, l === LAY.gelb || l === LAY.rot ? LAY.putz : LAY.putz, l === LAY.gelb ? hex('#cfa873') : l === LAY.rot ? hex('#a8705c') : l === LAY.alt ? hex('#a59a8a') : col); }
      else for (let q = 0; q < lv; q++) { const y0 = q ? g + (q - 1) * f : 0, y1 = q === lv - 1 ? eave : g + q * f, r = q === 0 ? 0 : q === lv - 1 && lv > 2 ? 3 : q === 1 ? 1 : 2; strip(l, a, c, y0, y1, bays, r, col, v0); }
      const dx = (c[0] - a[0]) / len, dz = (c[1] - a[1]) / len, mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, orn = s === 'stuck' || s === 'gelb' || s === 'rot' || s === 'alt';
      const trim = s === 'alt' ? hex('#9b8f7d') : s === 'gelb' ? hex('#d6c29c') : hex('#ece4d2');
      if (fr && lv > 1) { // Gesimse
        if (orn) { G.box(mx + nx * .13, g - .1, mz + nz * .13, len, .2, .32, LAY.putz, trim, dx, dz); G.box(mx + nx * .2, eave - .62, mz + nz * .2, len, .26, .42, LAY.putz, trim, dx, dz); G.box(mx + nx * .3, eave - .36, mz + nz * .3, len, .3, .66, LAY.putz, trim, dx, dz); if (this.R() < .7) for (let q = .35; q < len; q += .7) this.detail(cx, cz).box(a[0] + dx * q + nx * .24, eave - .74, a[1] + dz * q + nz * .24, .2, .4, .44, LAY.putz, trim, dx, dz); }
        else if (s === 'genoss') G.box(mx + nx * .16, eave - .28, mz + nz * .16, len, .26, .34, LAY.putz, trim, dx, dz);
        // Regenrohr
        G.box(a[0] + dx * .18 + nx * .1, .3, a[1] + dz * .18 + nz * .1, .11, eave - .6, .11, LAY.blech, hex('#8d9491'), dx, dz);
        // Erker und Balkone
        const bw = len / bays, door = MAP.addr.some(q => q[6] === b.i && q[7] === j);
        if (orn && bays >= 3 && lv >= 3 && R() < .5) { const k = bays >= 5 ? (R() < .5 ? 1 : bays - 2) : (bays >> 1), erk = R() < .45, x = a[0] + dx * (k + .5) * bw, z = a[1] + dz * (k + .5) * bw;
          if (erk) { const w = bw * .94, d = .85, P0 = [x - dx * w / 2 + nx * d, z - dz * w / 2 + nz * d], P1 = [x + dx * w / 2 + nx * d, z + dz * w / 2 + nz * d], Q0 = [x - dx * w / 2, z - dz * w / 2], Q1 = [x + dx * w / 2, z + dz * w / 2], top = eave - f * (lv > 3 ? 1 : 0) - .75;
            for (let q = 1; g + q * f <= top + .8; q++) { const y0 = g + (q - 1) * f, y1 = g + q * f; strip(L, P0, P1, y0, y1, 1, q === 1 ? 1 : 2, tint, v0 + k); const ec = s === 'gelb' ? hex('#cfae7c') : s === 'rot' ? hex('#b98a74') : tint; G.plain(Q0[0], Q0[1], P0[0], P0[1], y0, y1, LAY.putz, ec); G.plain(P1[0], P1[1], Q1[0], Q1[1], y0, y1, LAY.putz, ec); G.box(x + nx * .45, y1 - .1, z + nz * .45, w + .12, .14, .98, LAY.putz, trim, dx, dz); b.et = y1; }
            const yt = b.et || top; G.box(x + nx * .45, yt, z + nz * .45, w + .3, .22, 1.15, LAY.putz, trim, dx, dz); G.quad([Q1[0], g, Q1[1]], [P1[0], g, P1[1]], [P0[0], g, P0[1]], [Q0[0], g, Q0[1]], [0, 0], [.2, 0], [.2, .5], [0, .5], LAY.putz, trim); G.box(x + nx * .4, g - .35, z + nz * .4, w * .8, .35, .6, LAY.putz, trim, dx, dz); }
          else for (let q = 1; q < lv - 1; q++) this.balcony(G, x, g + (q - 1) * f + .06, z, dx, dz, nx, nz, bw * .95, trim); }
        else if (s === 'modern' && bays >= 5 && R() < .55) for (let k = 2; k < bays; k += 4) for (let q = 1; q < lv; q++) this.balcony(G, a[0] + dx * (k + .5) * bw, g + (q - 1) * f + .05, a[1] + dz * (k + .5) * bw, dx, dz, nx, nz, bw * .9, hex('#d8d4ca'));
      }
    }
    const red = s === 'genoss' || s === 'modern' || R() < .3, rt = hex(R.pick(red ? DACH : DUNKEL));
    if (s === 'genoss') { const q = hex('#b45a3e'); rt[0] = q[0]; rt[1] = q[1]; rt[2] = q[2]; }
    if (b.roof === 'mansard' && this.mansard(b, G, rt)) return; if (b.roof === 'gable' && this.gable(b, G, rt)) return; this.flatRoof(b, G);
  }
  balcony(G, x, y, z, dx, dz, nx, nz, w, col) {
    const d = 1.05; G.box(x + nx * d / 2, y - .16, z + nz * d / 2, w, .16, d, LAY.putz, col, dx, dz); const ir = hex('#3c3a38'); G.box(x + nx * d, y + .95, z + nz * d, w, .05, .05, LAY.blech, ir, dx, dz); for (const s of [-1, 1]) G.box(x + dx * s * w / 2 + nx * d / 2, y + .95, z + dz * s * w / 2 + nz * d / 2, .05, .05, d, LAY.blech, ir, dx, dz);
    for (let q = -w / 2; q <= w / 2 + .01; q += w / 12) this.detail(x, z).box(x + dx * q + nx * d, y, z + dz * q + nz * d, .025, .95, .025, LAY.blech, ir, dx, dz);
  }
  flatRoof(b, G, y = b.eave + .02, p = b.p, lay = LAY.blech, col = hex('#77736e')) {
    const sh = p.map(q => new THREE.Vector2(q[0], q[1])); for (const t of THREE.ShapeUtils.triangulateShape(sh, [])) { const [A, B, C] = t.map(i => [p[i][0], y, p[i][1]]), u = q => [q[0] / 6, q[2] / 6], cr = (B[0] - A[0]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[0] - A[0]); cr < 0 ? G.tri(A, B, C, u(A), u(B), u(C), lay, col) : G.tri(A, C, B, u(A), u(C), u(B), lay, col); }
    if (p === b.p) for (let j = 0; j < p.length; j++) if (b.e[j] < 100) { const a = p[j], c = p[(j + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > .3) G.box((a[0] + c[0]) / 2, b.eave - .1, (a[1] + c[1]) / 2, l, .34, .3, LAY.blech, hex('#9a978f'), (c[0] - a[0]) / l, (c[1] - a[1]) / l); }
  }
  chimneys(b, G, y, p, k) { const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length; for (let i = 0; i < k; i++) { const q = b.R.pick(p), t = .25 + b.R() * .4, x = q[0] + (cx - q[0]) * t, z = q[1] + (cz - q[1]) * t; G.box(x, y - 1.2, z, .95, 2.5, .55, LAY.ziegel, hex('#d08a72')); G.box(x, y + 1.3, z, 1.1, .12, .7, LAY.putz, hex('#8d867c')); } }
  mansard(b, G, rt) {
    const { p, e, eave, R } = b, n = p.length, off = 1.35, rise = 2.5, q = []; if (n > 26) return false;
    const E = p.map((a, j) => { const c = p[(j + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = (c[1] - a[1]) / l, nz = -(c[0] - a[0]) / l, o = e[j] >= 100 || l < .8 ? 0 : off; return { a, nx, nz, d: a[0] * nx + a[1] * nz - o, o, l }; });
    for (let j = 0; j < n; j++) { const A = E[(j + n - 1) % n], C = E[j], det = A.nx * C.nz - A.nz * C.nx; if (Math.abs(det) < .12) { const o = (A.o + C.o) / 2; q.push([p[j][0] - C.nx * o, p[j][1] - C.nz * o]); } else { const x = (A.d * C.nz - C.d * A.nz) / det, z = (A.nx * C.d - C.nx * A.d) / det; if (Math.hypot(x - p[j][0], z - p[j][1]) > 4) return false; q.push([x, z]); } }
    const ar = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; s += a[0] * c[1] - c[0] * a[1]; } return s / 2; }, A0 = ar(p), A1 = ar(q); if (A1 / A0 < .3 || A1 / A0 > 1.01) return false;
    for (let j = 0; j < n; j++) if ((q[(j + 1) % n][0] - q[j][0]) * (p[(j + 1) % n][0] - p[j][0]) + (q[(j + 1) % n][1] - q[j][1]) * (p[(j + 1) % n][1] - p[j][1]) < 0) return false;
    const y0 = eave - .06, y1 = eave + rise;
    for (let j = 0; j < n; j++) { const a = p[j], c = p[(j + 1) % n], qa = q[j], qc = q[(j + 1) % n], L = E[j].l; if (E[j].o || L < .8) G.quad([c[0], y0, c[1]], [a[0], y0, a[1]], [qa[0], y1, qa[1]], [qc[0], y1, qc[1]], [0, .72], [L / 4, .72], [L / 4, 0], [0, 0], LAY.dach, rt); else G.plain(a[0], a[1], c[0], c[1], y0, y1 - .1, LAY.ziegel, hex('#d0927a'));
      const bays = this.bays[b.i][j]; if (e[j] === 2 && bays >= 2) { const dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L, { nx, nz } = E[j], bw = L / bays; for (let k = R.int(0, 1); k < bays; k += 2) this.dormer(G, a[0] + dx * (k + .5) * bw - nx * .32, eave + .35, a[1] + dz * (k + .5) * bw - nz * .32, dx, dz, nx, nz, rt, R.int(0, 3)); } }
    this.flatRoof(b, G, y1, q); this.chimneys(b, G, y1, q, R.int(1, 3)); return true;
  }
  dormer(G, x, y, z, dx, dz, nx, nz, rt, k) {
    const w = 1.35, h = 1.75, d = 1.5, c = hex('#e8e0d0'), a = [x - dx * w / 2, z - dz * w / 2], b = [x + dx * w / 2, z + dz * w / 2], A = [a[0] - nx * d, a[1] - nz * d], B = [b[0] - nx * d, b[1] - nz * d];
    G.wall(a[0], a[1], b[0], b[1], y, y + h, (k * 256 + 70) / 1024, (k * 256 + 186) / 1024, 826 / 1024, 982 / 1024, LAY.stuck, c); G.plain(A[0], A[1], a[0], a[1], y, y + h, LAY.dach, rt); G.plain(b[0], b[1], B[0], B[1], y, y + h, LAY.dach, rt); G.box(x - nx * (d / 2 - .1), y + h, z - nz * (d / 2 - .1), w + .25, .12, d + .2, LAY.blech, hex('#6b6864'), dx, dz);
  }
  gable(b, G, rt) { // Satteldach: Traufe an der laengsten Strassenseite
    const { p, e, eave, R } = b, n = p.length; let bj = -1, bl = 0; for (let j = 0; j < n; j++) { const c = p[(j + 1) % n], l = Math.hypot(c[0] - p[j][0], c[1] - p[j][1]) * (e[j] === 2 ? 1.6 : 1); if (l > bl) { bl = l; bj = j; } }
    const a = p[bj], c = p[(bj + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = -(c[1] - a[1]) / l, nz = (c[0] - a[0]) / l, tx = -nz, tz = nx, D = q => (q[0] - a[0]) * nx + (q[1] - a[1]) * nz, ds = p.map(D), lo = Math.min(...ds), hi = Math.max(...ds), dep = hi - lo; if (dep > 22 || dep < 3) return false;
    const rg = lo + dep / 2, H = Math.min(dep * .43, 5.2), h = d => H * (1 - Math.abs(d - rg) / (dep / 2)), ov = .35;
    for (const s of [-1, 1]) { const o = []; for (let j = 0; j < n; j++) { const P = p[j], Q = p[(j + 1) % n], dp = (ds[j] - rg) * s, dq = (ds[(j + 1) % n] - rg) * s; if (dp >= 0) o.push(P); if (dp * dq < 0) { const t = dp / (dp - dq); o.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); } } if (o.length < 3) continue;
      const sl = Math.hypot(dep / 2, H) / (dep / 2); for (const t of THREE.ShapeUtils.triangulateShape(o.map(q => new THREE.Vector2(q[0], q[1])), [])) { const V = t.map(i => { const d = D(o[i]); return [o[i][0], eave + h(d), o[i][1]]; }), U = t.map(i => [((o[i][0] - a[0]) * tx + (o[i][1] - a[1]) * tz) / 4 * s, Math.abs(D(o[i]) - rg) * sl / 4]); const [A, B, C] = V, cr = (B[0] - A[0]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[0] - A[0]); cr < 0 ? G.tri(A, B, C, U[0], U[1], U[2], LAY.dach, rt) : G.tri(A, C, B, U[0], U[2], U[1], LAY.dach, rt); } }
    const gc = b.tint; for (let j = 0; j < n; j++) { const P = p[j], Q = p[(j + 1) % n], S = [[P, ds[j]]]; if ((ds[j] - rg) * (ds[(j + 1) % n] - rg) < 0) { const t = (rg - ds[j]) / (ds[(j + 1) % n] - ds[j]); S.push([[P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t], rg]); } S.push([Q, ds[(j + 1) % n]]);
      for (let k = 0; k + 1 < S.length; k++) { const [A, da] = S[k], [B, dB] = S[k + 1], ya = eave + h(da), yb = eave + h(dB); if (ya < eave + .1 && yb < eave + .1) continue; G.quad([B[0], eave, B[1]], [A[0], eave, A[1]], [A[0], ya, A[1]], [B[0], yb, B[1]], [0, 0], [1, 0], [1, -.5], [0, -.5], LAY.putz, gc); } }
    // Traufueberstand, Gauben, Schornsteine
    const dx = (c[0] - a[0]) / l, dz = (c[1] - a[1]) / l, on = [-nx, -nz]; const k0 = H / (dep / 2); G.quad([c[0] + on[0] * ov, eave - ov * k0, c[1] + on[1] * ov], [a[0] + on[0] * ov, eave - ov * k0, a[1] + on[1] * ov], [a[0], eave, a[1]], [c[0], eave, c[1]], [0, .1], [l / 4, .1], [l / 4, 0], [0, 0], LAY.dach, rt);
    G.box((a[0] + c[0]) / 2 + on[0] * ov, eave - ov * k0 - .1, (a[1] + c[1]) / 2 + on[1] * ov, l, .12, .14, LAY.blech, hex('#8d9491'), dx, dz);
    const bays = this.bays[b.i][bj]; if (bays >= 4 && H > 3) for (let k = 1; k < bays; k += 3) this.dormer(G, a[0] + dx * (k + .5) * l / bays + nx * 1.1, eave + .5, a[1] + dz * (k + .5) * l / bays + nz * 1.1, dx, dz, on[0], on[1], rt, k % 4);
    const m = [(a[0] + c[0]) / 2 + nx * dep / 2, (a[1] + c[1]) / 2 + nz * dep / 2]; for (let k = -1; k <= 1; k += 2) G.box(m[0] + dx * l * .28 * k + nx * .7, eave + H - .8, m[1] + dz * l * .28 * k + nz * .7, .9, 1.9, .55, LAY.ziegel, hex('#d08a72'), dx, dz); return true;
  }
  // ---------- Tueren, Hausnummern, Schilder
  signs() {
    const A = this.addr = [], dp = [], du = [], np = [], nu = [], sp = [], su = [], wp = [], wu = [];
    const put = (P, U, x, y, z, rx, rz, w, h, r) => { const a = [x - rx * w / 2, y, z - rz * w / 2], b = [x + rx * w / 2, y, z + rz * w / 2], c = [b[0], y + h, b[2]], d = [a[0], y + h, a[2]]; P.push(...a, ...b, ...c, ...a, ...c, ...d); U.push(r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[1], r[2], r[3], r[0], r[3]); };
    const nums = [...new Set(MAP.addr.map(a => a[1]))], NA = textAtlas(nums, 64, 64, 1024, (c, s, w, h) => { c.fillStyle = '#e9ecec'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b3f86'; c.fillRect(3, 3, w - 6, h - 6); c.strokeStyle = '#e9ecec'; c.lineWidth = 2; c.strokeRect(7, 7, w - 14, h - 14); c.fillStyle = '#fff'; c.font = `bold ${s.length > 3 ? 20 : s.length > 2 ? 25 : 32}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, w / 2, h / 2 + 2); });
    for (const [s, no, x, z, nx, nz, bi, ej] of MAP.addr) {
      const b = this.b[bi], a = b.p[ej], c = b.p[(ej + 1) % b.p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = this.bays[bi][ej] || 1, dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L; let k = clamp(Math.floor(((x - a[0]) * dx + (z - a[1]) * dz) / (L / n)), 0, n - 1);
      const X = a[0] + dx * (k + .5) * L / n, Z = a[1] + dz * (k + .5) * L / n, h = b.g * .855, w = Math.min(h / 2, L / n * .9), i = (bi * 7 + k) % 6 + (b.s === 'genoss' || b.s === 'modern' ? 2 : 0), rx = -dx, rz = -dz;
      if (A.some(q => q.b === b && Math.hypot(q.x - X, q.z - Z) < .4)) continue;
      put(dp, du, X + nx * .05, KERB, Z + nz * .05, rx, rz, w, h, [i / 8, 0, (i + 1) / 8, 1]); put(np, nu, X + nx * .07 + rx * (w / 2 + .32), 1.95, Z + nz * .07 + rz * (w / 2 + .32), rx, rz, .34, .34, NA.uv.get(no));
      const G = this.chunk(X, Z); G.box(X + nx * .3, 0, Z + nz * .3, w + .3, .27, .6, LAY.putz, hex('#a9a297'), dx, dz);
      A.push({ s, street: MAP.streets[s], no, x: X, z: Z, nx, nz, b, w, h, door: i });
    }
    const mesh = (P, U, tex, o = {}) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: .55, ...o })); m.receiveShadow = true; this.group.add(m); return m; };
    this.doorTex = doorAtlas(); mesh(dp, du, this.doorTex); mesh(np, nu, NA.tex, { roughness: .3 });
    const kinds = [...new Set(MAP.shops.map(s => s[0]))], cols = ['#7a2330', '#1f4d3a', '#22406e', '#7a5a1e', '#3a3a3e', '#5a2a5e'], SA = textAtlas(kinds, 512, 80, 1024, (c, s, w, h, i) => { c.fillStyle = cols[i % 6]; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,235,190,.6)'; c.lineWidth = 3; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#f6ead0'; c.font = `bold 46px ${i % 2 ? 'Georgia' : 'Arial'}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, w / 2, h / 2 + 3); });
    const wc = canvas(512, 256), c = wc.getContext('2d'); c.fillStyle = '#26221f'; c.fillRect(0, 0, 512, 256); const g = c.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, '#5a6a72'); g.addColorStop(.5, '#2b343a'); g.addColorStop(1, '#4a565c'); for (const x of [12, 262]) { c.fillStyle = g; c.fillRect(x, 12, 238, 232); const R = rng(x); for (let i = 0; i < 26; i++) { c.fillStyle = `hsla(${R() * 60 + 10},45%,${35 + R() * 35}%,.75)`; const h = 14 + R() * 40; c.fillRect(x + 8 + R() * 200, 236 - h - (i % 2) * 70, 14 + R() * 22, h); } c.fillStyle = 'rgba(255,255,255,.13)'; c.beginPath(); c.moveTo(x, 12); c.lineTo(x + 120, 12); c.lineTo(x, 200); c.fill(); }
    for (const [k, x, z, nx, nz] of MAP.shops) { if (A.some(q => Math.hypot(q.x - x, q.z - z) < 2.6)) { put(sp, su, x + nx * .16, 3.05, z + nz * .16, nz, -nx, 3, .47, SA.uv.get(k)); continue; } put(sp, su, x + nx * .16, 2.95, z + nz * .16, nz, -nx, 4, .62, SA.uv.get(k)); put(wp, wu, x + nx * .09, .5, z + nz * .09, nz, -nx, 3.8, 2.35, [0, 0, 1, 1]); }
    mesh(sp, su, SA.tex); mesh(wp, wu, canvasTex(wc), { roughness: .12, metalness: .3 });
    this.streetSigns(put, mesh);
    this.ch.forEach(G => { if (!G.p.length) return; const m = new THREE.Mesh(G.build(), this.mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); });
  }
  streetSigns(put, mesh) {
    const at = new Map(); for (const r of this.roads) if (r.n >= 0) r.p.forEach((q, i) => { const k = q.join(); if (!at.has(k)) at.set(k, []); const o = r.p[i + 1] || r.p[i - 1]; at.get(k).push([r.n, o[0] - q[0], o[1] - q[1]]); });
    const names = [...new Set(this.roads.filter(r => r.n >= 0).map(r => MAP.streets[r.n]))], T = textAtlas(names, 512, 64, 2048, (c, s, w, h) => { c.fillStyle = '#f2f2ee'; c.fillRect(0, 0, w, h); c.strokeStyle = '#222'; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#16181a'; let f = 40; c.font = `bold ${f}px Arial Narrow, Arial`; while (c.measureText(s).width > w - 40) c.font = `bold ${--f}px Arial Narrow, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, w / 2, h / 2 + 2); });
    const P = [], U = [], done = []; for (const [k, l] of at) { const u = [...new Map(l.map(q => [q[0], q])).values()]; if (u.length < 2) continue; const [x, z] = k.split(',').map(Number); if (done.some(d => Math.hypot(d[0] - x, d[1] - z) < 26)) continue; let best = null; for (let r = 5; r < 13 && !best; r += .7) for (let a = 0; a < 6.28; a += .4) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, d = this.sdf(X, Z); if (d > .5 && d < 1.3) { best = [X, Z]; break; } } if (!best) continue; done.push([x, z]);
      const [X, Z] = best; this.chunk(X, Z).box(X, 0, Z, .07, 3.05, .07, LAY.blech, hex('#8d9296')); this.grid.circ(X, Z, .08); u.slice(0, 2).forEach((q, i) => { const L = Math.hypot(q[1], q[2]) || 1, dx = q[1] / L, dz = q[2] / L, w = 1.5; for (const s of [1, -1]) put(P, U, X + dx * w * .5 + dz * .03 * -s, 2.55 + i * .24, Z + dz * w * .5 + dx * .03 * s, dx * s, dz * s, w, .2, T.uv.get(MAP.streets[q[0]])); }); }
    mesh(P, U, T.tex, { roughness: .4 });
  }
  // ---------- Baeume
  trees() {
    const bark = new THREE.MeshStandardMaterial({ map: barkTex(), roughness: .95 }), leaf = new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: .42, side: THREE.DoubleSide, roughness: .75, vertexColors: true }); this.wind = { value: 0 };
    leaf.onBeforeCompile = s => { s.uniforms.wt = this.wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wt;').replace('#include <begin_vertex>', `vec3 transformed=position; { vec3 w=(instanceMatrix*vec4(position,1.)).xyz; transformed.x+=sin(wt*1.3+w.x*.35+w.y*.6)*.07; transformed.y+=sin(wt*2.1+w.z*.7)*.04; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.10,.13,.03);').replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection=1.;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
    const V = [0, 1, 2].map(v => this.treeGeo(v)), all = pts(MAP.trees), T = this.treeList = []; const R = rng(5);
    // Platanen am Johannesplatz und um die Kirche (Lage nach Augenschein, nicht in OSM erfasst)
    const free = (x, z, d) => !all.some(t => Math.hypot(t[0] - x, t[1] - z) < d) && this.grid.push({ x, z }, 2.2) === 0;
    for (let x = -175; x < 120; x += 2) for (let z = -75; z < 75; z += 2) { const s = this.sdf(x, z); if (s > 1.3 && s < 3.4 && ((x > -165 && x < 22 && Math.abs(z) < 42 && this.isle(x, z)) || (x > 24 && x < 112 && Math.abs(z + 12) < 40 && this.green(x, z))) && free(x, z, 9.5)) all.push([x, z]); }
    this.gardens(all, R, free);
    for (const [x, z] of all) if (this.sdf(x, z) > -.2 || true) T.push([x, z, R.range(.8, 1.15) * (Math.abs(x + 60) < 180 && Math.abs(z) < 45 ? 1.1 : z > 18 && Math.hypot(x - 40, z - 80) < 130 ? .5 : .85), R() * 6.28, R.int(0, 2)]);
    const cells = new Map(); for (const t of T) { const k = Math.floor(t[0] / 160) + ',' + Math.floor(t[1] / 160) + ',' + t[4]; cells.has(k) ? cells.get(k).push(t) : cells.set(k, [t]); this.grid.circ(t[0], t[1], .3 * t[2]); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), col = new THREE.Color(); for (const [k, l] of cells) { const v = +k.split(',')[2]; for (const [g, m, lf] of [[V[v].t, bark, 0], [V[v].l, leaf, 1]]) { const I = new THREE.InstancedMesh(g, m, l.length); l.forEach((t, i) => { M.compose(new THREE.Vector3(t[0], .05, t[1]), Q.setFromAxisAngle(U, t[3]), new THREE.Vector3(t[2], t[2], t[2])); I.setMatrixAt(i, M); if (lf) I.setColorAt(i, col.setHSL(.24 + R() * .03 - .015, .25, .82 + R() * .14)); }); I.castShadow = true; I.receiveShadow = !lf; I.computeBoundingSphere(); this.group.add(I); } }
  }
  up(x, z) { this.upD ??= this.upT.image.getContext('2d').getImageData(0, 0, this.nx, this.nz).data; const q = ((x - X0) * 2) | 0, j = ((z - Z0) * 2) | 0, i = (j * this.nx + q) * 4; return q < 0 || j < 0 || q >= this.nx || j >= this.nz ? [0, 0, 0] : [this.upD[i], this.upD[i + 1], this.upD[i + 2]]; }
  green(x, z) { return this.up(x, z)[0] > 128; }
  isle(x, z) { return this.green(x, z) || this.up(x, z)[1] > 128; }
  gardens(all, R, free) { // Kleingartenanlage an der Johanneskirche
    const G = new GB(), hs = ['#7d5b3c', '#5e6f52', '#93785a', '#6a5545', '#8d8a78'], P = MAP.areas.filter(a => a[0] === 'g').map(a => pts(a[1])), A = p => { let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }); return Math.abs(s / 2); };
    const big = P.filter(p => { const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]); return A(p) > 6000 && c[1] > 15 && Math.hypot(c[0] - 40, c[1] - 80) < 130; }), ins = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
    for (const p of big) { const xs = p.map(q => q[0]), zs = p.map(q => q[1]); for (let x = Math.min(...xs) + 7; x < Math.max(...xs); x += 15) for (let z = Math.min(...zs) + 7; z < Math.max(...zs); z += 13) { const X = x + R() * 4 - 2, Z = z + R() * 3 - 1.5; if (![[-5, -4], [5, -4], [5, 4], [-5, 4]].every(o => ins(p, X + o[0], Z + o[1])) || this.up(X, Z)[1] > 60 || !free(X, Z, 3)) continue; const c = hex(R.pick(hs)), w = R.range(3, 4.6), d = R.range(2.6, 3.4); G.box(X, 0, Z, w, 2.2, d, LAY.putz, c); G.box(X, 2.2, Z, w + .6, .16, d + .7, LAY.dach, hex(R.pick(['#8a4a38', '#4e4a48', '#6d7a66']))); G.box(X + w * .2, .1, Z + d / 2 + .02, .8, 1.8, .06, LAY.putz, hex('#efe8d8')); this.grid.circ(X, Z, 1.7); G.box(X, 0, Z + 6.2, 13, 1.1, .5, LAY.dach, hex('#4f6b38'), 1, 0, 2.2); if (R() < .75) all.push([X + R.range(-5, 5), Z + R.range(3.2, 5)]); } }  if (G.p.length) { const m = new THREE.Mesh(G.build(), this.mat); m.castShadow = m.receiveShadow = true; this.group.add(m); } }
  treeGeo(v) {
    const R = rng(v + 40), P = [], N = [], U = [], ix = [], tips = [];
    const tube = (a, b, r0, r1, seg = 7) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); d.normalize(); const s = new THREE.Vector3(1, 0, .2).cross(d).normalize(), t = new THREE.Vector3().crossVectors(d, s), o = P.length / 3; for (let i = 0; i <= 1; i++) for (let k = 0; k <= seg; k++) { const an = k / seg * 6.283, n = s.clone().multiplyScalar(Math.cos(an)).addScaledVector(t, Math.sin(an)), q = (i ? b : a).clone().addScaledVector(n, i ? r1 : r0); P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); U.push(k / seg * 1.5, i * L / 2); } for (let k = 0; k < seg; k++) ix.push(o + k, o + k + 1, o + k + seg + 2, o + k, o + k + seg + 2, o + k + seg + 1); };
    const grow = (a, dir, len, r, lvl) => { let p = a, d = dir.clone(); const n = lvl === 0 ? 3 : 2; for (let i = 0; i < n; i++) { d.add(new THREE.Vector3(R() - .5, R() * .25 - (lvl ? .05 : 0), R() - .5).multiplyScalar(lvl ? .45 : .16)).normalize(); const q = p.clone().addScaledVector(d, len / n); tube(p, q, r * (1 - i / n * .35), r * (1 - (i + 1) / n * .35), lvl > 1 ? 4 : 7); p = q; if (lvl > 0) tips.push([p.clone(), lvl]); } if (lvl < 3) { const k = lvl === 0 ? 5 : 3, a0 = R() * 6; for (let i = 0; i < k; i++) { const an = a0 + i / k * 6.283 + R() * .5, sp = lvl ? .8 : .95, dd = d.clone().multiplyScalar(lvl ? .7 : .75).add(new THREE.Vector3(Math.cos(an) * sp, .12, Math.sin(an) * sp)).normalize(); grow(p, dd, len * (lvl ? .72 : .85), r * .56, lvl + 1); } } };
    grow(new THREE.Vector3(0, -.1, 0), new THREE.Vector3(0, 1, 0), 4.1 + v * .4, .3, 0);
    const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); t.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); t.setIndex(ix);
    const lp = [], ln = [], lu = [], lc = [], C = new THREE.Vector3(0, 8, 0), cl = tips.filter(q => q[1] >= 2), want = this.low ? 100 : 170; for (let i = 0; i < want; i++) { const [q] = cl[(i * 7) % cl.length], s = R.range(1.2, 2.1), c = q.clone().add(new THREE.Vector3(R() - .5, R() - .4, R() - .5).multiplyScalar(1.5)), a = new THREE.Vector3(R() - .5, (R() - .5) * .8, R() - .5).normalize(), b = new THREE.Vector3(R() - .5, R() - .5, R() - .5).cross(a).normalize(), n = c.clone().sub(C); n.y = n.y * 1.3 + 1.2; n.normalize(); const dark = clamp(.5 + c.distanceTo(C) / 9 * .5 + (c.y - 7) * .03, .45, 1); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { lp.push(c.x + (a.x * x + b.x * y) * s, c.y + (a.y * x + b.y * y) * s, c.z + (a.z * x + b.z * y) * s); ln.push(n.x, n.y, n.z); lu.push(x * .5 + .5, y * .5 + .5); lc.push(dark, dark, dark); } }
    const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); l.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3)); l.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2)); l.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3)); return { t, l };
  }
  inst(geos, list, cell = 200, cast = true, far = 0) { // geos: [[geometry, material, colorFn?]], list: [x,y,z,rot,scale,seed]
    const cells = new Map(), out = []; list.forEach((t, i) => { const k = Math.floor(t[0] / cell) + ',' + Math.floor(t[2] / cell); t.id = i; cells.has(k) ? cells.get(k).push(t) : cells.set(k, [t]); });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), V = new THREE.Vector3();
    for (const l of cells.values()) for (const [g, m, cf] of geos) { const I = new THREE.InstancedMesh(g, m, l.length); l.forEach((t, i) => { const s = t[4] ?? 1; M.compose(V.set(t[0], t[1], t[2]), Q.setFromAxisAngle(U, t[3] || 0), S.set(s, s, s)); I.setMatrixAt(i, M); if (cf) I.setColorAt(i, cf(t)); (t.slots ??= []).push([I, i]); }); I.castShadow = cast; I.receiveShadow = true; if (far) { I.userData = { x: (Math.floor(l[0][0] / cell) + .5) * cell, z: (Math.floor(l[0][2] / cell) + .5) * cell, far }; this.far.push(I); } I.computeBoundingSphere(); this.group.add(I); out.push(I); } return out;
  }
  // ---------- Strassenmoebel
  props() {
    const R = rng(77), lamps = [], bins = [], bikes = [], inB = (x, z) => this.grid.push({ x, z }, .5) > 0;
    for (const r of this.roads) { if (r.c === 's') continue; let acc = 12; for (let i = 0; i + 1 < r.p.length; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L; while (acc < L) { const s = (Math.round(acc) % 2 ? 1 : -1), o = r.w / 2 + .55, x = ax + dx * acc - dz * o * s, z = az + dz * acc + dx * o * s; if (this.sdf(x, z) > .3 && !inB(x, z)) { lamps.push([x, KERB, z, Math.atan2(dz * s, -dx * s) + Math.PI, 1]); this.grid.circ(x, z, .1); } acc += 31; } acc -= L; } }
    const st = new THREE.MeshStandardMaterial({ color: '#6d7370', roughness: .5, metalness: .6 }), pole = new THREE.CylinderGeometry(.05, .08, 5.2, 8).translate(0, 2.6, 0), head = new THREE.SphereGeometry(.3, 12, 8, 0, 6.3, 0, 1.6).scale(1, .55, 1).translate(0, 5.2, 0), glass = new THREE.SphereGeometry(.22, 10, 8).translate(0, 5.12, 0); this.inst([[pole, st], [head, st], [glass, new THREE.MeshStandardMaterial({ color: '#f5f1e2', roughness: .3 })]], lamps, 260);
    for (const a of this.addr) { if (R() < .3) { const k = R.int(1, 3), tx = -a.nz, tz = a.nx, s = R() < .5 ? 1 : -1; for (let i = 0; i < k; i++) { const x = a.x + a.nx * .5 + tx * s * (a.w / 2 + 1.1 + i * .72), z = a.z + a.nz * .5 + tz * s * (a.w / 2 + 1.1 + i * .72); if (this.sdf(x, z) > .5) { bins.push([x, KERB, z, Math.atan2(a.nx, a.nz), 1, R.int(0, 3)]); this.grid.circ(x, z, .36); } } } else if (R() < .22) { const x = a.x + a.nx * .55 - a.nz * 1.9, z = a.z + a.nz * .55 + a.nx * 1.9; if (this.sdf(x, z) > .5) bikes.push([x, KERB, z, Math.atan2(a.nx, a.nz) + .08, 1, R.int(0, 5)]); } }
    const body = new THREE.BoxGeometry(.58, .95, .62).translate(0, .53, 0), bp = body.attributes.position; for (let i = 0; i < bp.count; i++) if (bp.getY(i) < .3) { bp.setX(i, bp.getX(i) * .82); bp.setZ(i, bp.getZ(i) * .8); } body.computeVertexNormals(); const lid = new THREE.BoxGeometry(.64, .08, .72).translate(0, 1.05, .03), dk = new THREE.MeshStandardMaterial({ color: '#33363a', roughness: .7 }), bc = ['#33363a', '#2f5fa8', '#d9b52c', '#5c4a35'].map(h => new THREE.Color(h)); this.inst([[body, dk], [lid, new THREE.MeshStandardMaterial({ roughness: .6 }), t => bc[t[5]]]], bins, 60, true, 130);
    const wh = [-.52, .52].map(x => new THREE.TorusGeometry(.33, .022, 6, 20).translate(x, .35, 0)), bar = (x0, y0, x1, y1, r = .018) => { const L = Math.hypot(x1 - x0, y1 - y0); return new THREE.CylinderGeometry(r, r, L, 6).rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2).translate((x0 + x1) / 2, (y0 + y1) / 2, 0); }, fr = [bar(-.52, .35, -.18, .85), bar(-.18, .85, .4, .85), bar(.4, .85, .05, .33), bar(.05, .33, -.52, .35), bar(.05, .33, -.2, .95), bar(.52, .35, .38, 1.02), new THREE.BoxGeometry(.24, .05, .13).translate(-.22, .98, 0), new THREE.BoxGeometry(.04, .03, .52).translate(.38, 1.03, 0)]; const mg = l => { const p = [], n = []; for (let g of l) { g = g.toNonIndexed(); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; }; this.mergeGeo = mg;
    const kc = ['#b03030', '#2f6f8f', '#3b7a4b', '#d9d4c8', '#222', '#c9862c'].map(h => new THREE.Color(h)); this.inst([[mg(wh), dk], [mg(fr), new THREE.MeshStandardMaterial({ roughness: .35, metalness: .4 }), t => kc[t[5]]]], bikes, 60, true, 110);
    // Zaeune, Mauern, Hecken
    const G = new GB(), rail = hex('#4b5a4e'), wall = hex('#b9ad98'), hed = hex('#56703c'); for (const [k, f] of MAP.walls) { const p = pts(f); for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .2) continue; const dx = (bx - ax) / L, dz = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2; this.grid.seg(ax, az, bx, bz, 1); if (k === 'w') { G.box(mx, 0, mz, L, 1.6, .25, LAY.putz, wall, dx, dz); G.box(mx, 1.6, mz, L, .1, .36, LAY.dach, hex('#a0604a'), dx, dz); } else if (k === 'h') G.box(mx, 0, mz, L, 1.4, .7, LAY.dach, hed, dx, dz, 2.2); else { G.box(mx, 1.1, mz, L, .05, .05, LAY.blech, rail, dx, dz); G.box(mx, .22, mz, L, .05, .05, LAY.blech, rail, dx, dz); for (let q = 0; q <= L; q += L > 40 ? .3 : .16) this.detail(mx, mz).box(ax + dx * q, .12, az + dz * q, .025, 1.05, .025, LAY.blech, rail, dx, dz); } } }
    // Spielplatz am Johannesplatz: Schaukel, Rutsche, Tischtennis, Baenke
    const wood = hex('#9a6b42'), stl = hex('#5f86a8'), bench = (x, z, a) => { const dx = Math.cos(a), dz = Math.sin(a); for (let i = 0; i < 3; i++) G.box(x - dz * (i * .14 - .14), .5, z + dx * (i * .14 - .14), 1.8, .05, .11, LAY.putz, wood, dx, dz); for (let i = 0; i < 2; i++) G.box(x - dz * -.27, .72 + i * .17, z + dx * -.27, 1.8, .11, .05, LAY.putz, wood, dx, dz); for (const s of [-1, 1]) G.box(x + dx * .7 * s, .1, z + dz * .7 * s, .07, .42, .45, LAY.blech, rail, dx, dz); this.grid.circ(x, z, .6); };
    const sx = -86, sz = -8; for (const q of [-3.2, 0, 3.2]) for (const s of [-1, 1]) G.box(sx + q, .1, sz + s * .9, .1, 2.5, .1, LAY.blech, stl); G.box(sx, 2.55, sz, 6.6, .12, .12, LAY.blech, stl); for (const q of [-1.6, 1.6]) { G.box(sx + q, .55, sz, .5, .05, .25, LAY.blech, hex('#2b2b2b')); for (const s of [-.23, .23]) G.box(sx + q + s, .58, sz, .02, 2, .02, LAY.blech, hex('#999')); } bench(-60, -3, 0); bench(-70, -14, .2); bench(-98, 4, 1.4); bench(30, -22, .1); bench(30, -2, .1);
    G.box(-79, .1, 0, .35, .75, 1.2, LAY.putz, hex('#bbb')); G.box(-79, .85, 0, 2.74, .07, 1.52, LAY.blech, hex('#3f7a68')); G.box(-79, .92, 0, .04, .15, 1.5, LAY.blech, hex('#888')); this.grid.circ(-79, 0, 1.1);
    const m = new THREE.Mesh(G.build(), this.mat); m.castShadow = m.receiveShadow = true; this.group.add(m); this.overhead();
    this.details = []; this.dt.forEach((g, k) => { const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = m.receiveShadow = true; const [i, j] = k.split(',').map(Number); m.userData = { x: (i + .5) * 65, z: (j + .5) * 65 }; this.details.push(m); this.group.add(m); });
  }
  overhead() { // Fahrleitung der Strassenbahn
    const P = [], poles = []; for (const p of this.rails) for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1]; P.push(ax, 5.6, az, bx, 5.6, bz); const L = Math.hypot(bx - ax, bz - az); if (L > 24 && Math.abs(ax - 498) < 12) for (let q = 12; q < L; q += 32) { const x = 498.6, z = az + (bz - az) * q / L; if (!poles.some(o => Math.abs(o[2] - z) < 26)) poles.push([x, KERB, z, 0, 1]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2a2a2a' })));
    this.inst([[this.mergeGeo([new THREE.CylinderGeometry(.08, .12, 6.6, 8).translate(0, 3.3, 0), new THREE.BoxGeometry(5, .07, .07).translate(0, 6, 0)]), new THREE.MeshStandardMaterial({ color: '#59635e', roughness: .6, metalness: .4 })]], poles, 300); for (const o of poles) this.grid.circ(o[0], o[2], .15);
  }
  cull(x, z, r) { for (const m of this.far) { const d = Math.hypot(m.userData.x - x, m.userData.z - z); m.visible = d < m.userData.far; m.castShadow = d < 95; } for (const m of this.details) m.visible = Math.hypot(m.userData.x - x, m.userData.z - z) < r; }
  // ---------- Strassennetz fuer Navi und Verkehr
  graph() {
    const id = this.nid = new Map(), N = this.nodes = [], get = q => { const k = q.join(); if (!id.has(k)) { id.set(k, N.length); N.push({ x: q[0], z: q[1], e: [] }); } return id.get(k); };
    for (const r of this.roads) { if (r.c === 's') continue; for (let i = 0; i + 1 < r.p.length; i++) { const a = get(r.p[i]), b = get(r.p[i + 1]), L = Math.hypot(r.p[i][0] - r.p[i + 1][0], r.p[i][1] - r.p[i + 1][1]); if (a === b) continue; N[a].e.push({ to: b, L, r }); N[b].e.push({ to: a, L, r, rev: !!r.o }); } }
    const seen = new Int32Array(N.length); let best = 0, bc = 0, c = 0; for (let i = 0; i < N.length; i++) if (!seen[i]) { c++; let n = 0; const st = [i]; seen[i] = c; while (st.length) { const k = st.pop(); n++; for (const e of N[k].e) if (!seen[e.to]) { seen[e.to] = c; st.push(e.to); } } if (n > bc) { bc = n; best = c; } } this.main = i => seen[i] === best;
  }
  nearestNode(x, z) { let b = 0, bd = 1e9; this.nodes.forEach((n, i) => { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd && this.main(i)) { bd = d; b = i; } }); return b; }
  nearestRoad(x, z, flt) { let best = { d: 1e9 }; for (const r of this.roads) { if (r.c === 's' || (flt && !flt(r))) continue; for (let i = 0; i + 1 < r.p.length; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1), X = ax + dx * t, Z = az + dz * t, d = Math.hypot(x - X, z - Z); if (d < best.d) best = { d, x: X, z: Z, r, i, dx: dx / Math.sqrt(L), dz: dz / Math.sqrt(L) }; } } return best; }
  route(x0, z0, x1, z1) {
    const N = this.nodes, ok = r => this.main(this.nid.get(r.p[0].join())), A = this.nearestRoad(x0, z0, ok), B = this.nearestRoad(x1, z1, ok), ends = q => [q.r.p[q.i], q.r.p[q.i + 1]].map((p, k) => ({ n: this.nid.get(p.join()), d: Math.hypot(p[0] - q.x, p[1] - q.z) * (q.r.o && k === 0 ? 6 : 1), b: Math.hypot(p[0] - q.x, p[1] - q.z) * (q.r.o && k === 1 ? 6 : 1) }));
    if (A.r === B.r && A.i === B.i) return [[A.x, A.z], [B.x, B.z]];
    const D = new Float64Array(N.length).fill(1e9), pr = new Int32Array(N.length).fill(-1), Q = []; for (const e of ends(A)) { D[e.n] = e.d; Q.push([e.d, e.n]); }
    while (Q.length) { let m = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[m][0]) m = i; const [d, n] = Q[m]; Q[m] = Q[Q.length - 1]; Q.pop(); if (d > D[n]) continue; for (const e of N[n].e) { const c = d + e.L * (e.zu ? 60 : e.rev ? 6 : 1); if (c < D[e.to]) { D[e.to] = c; pr[e.to] = n; Q.push([c, e.to]); } } }
    const E = ends(B).sort((a, b) => D[a.n] + a.b - D[b.n] - b.b)[0], o = []; for (let n = E.n; n >= 0; n = pr[n]) o.push([N[n].x, N[n].z]); o.reverse(); o.push([B.x, B.z]); return [[A.x, A.z], ...o];
  }
}
