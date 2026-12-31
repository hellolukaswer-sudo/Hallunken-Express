// Bildschirmlage: Bleibt das Handy hochkant (Drehsperre, App im Hochformat), wird das ganze Spiel um 90 Grad gedreht.
export const V = { w: innerWidth, h: innerHeight, rot: false };
const app = document.getElementById('app'), root = document.documentElement;
export function fit() {
  const W = innerWidth || root.clientWidth || 1, H = innerHeight || root.clientHeight || 1;
  V.rot = H > W && (matchMedia('(any-pointer:coarse)').matches || W <= 600); V.w = V.rot ? H : W; V.h = V.rot ? W : H;
  app.style.cssText = V.rot ? `inset:auto;left:0;top:0;width:${V.w}px;height:${V.h}px;transform-origin:0 0;transform:translateX(${W}px) rotate(90deg)` : '';
  root.classList.toggle('rot', V.rot); root.classList.toggle('flach', V.h <= 360); root.style.setProperty('--vw', V.w / 100 + 'px'); root.style.setProperty('--vh', V.h / 100 + 'px');
}
// Fingerposition -> Spielkoordinaten
export const pos = e => V.rot ? [e.clientY, V.h - e.clientX] : [e.clientX, e.clientY];
// Anteil (0..1) innerhalb eines Elements
export const rel = (e, el) => { const b = el.getBoundingClientRect(); return V.rot ? [(e.clientY - b.top) / b.height, (b.right - e.clientX) / b.width] : [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
fit();
