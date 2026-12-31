// Kleine Helfer
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export function rng(seed) {
  let s = (seed * 2654435761 >>> 0) || 1;
  const f = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  f.range = (a, b) => a + f() * (b - a);
  return f;
}
// kachelbares Wertrauschen
export function makeNoise(seed, n = 64) {
  const r = rng(seed), g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y, per) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const m = v => ((v % per) + per) % per, a = m(xi), b = m(xi + 1), c = m(yi) * n, d = m(yi + 1) * n;
    return lerp(lerp(g[c + a], g[c + b], fx), lerp(g[d + a], g[d + b], fx), fy);
  };
}
export function fbmTile(S, seed, base = 4, oct = 5) {
  const N = makeNoise(seed), o = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = .5, f = base, v = 0; for (let k = 0; k < oct && f <= 64; k++) { v += a * N(x / S * f, y / S * f, f); a *= .5; f *= 2; }
    o[y * S + x] = v;
  }
  return o;
}
export const $ = id => document.getElementById(id);
