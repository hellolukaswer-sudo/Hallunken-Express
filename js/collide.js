export class Grid {
  constructor(cs = 12) { this.cs = cs; this.s = new Map(); this.c = new Map(); }
  k(x, z) { return (Math.floor(x / this.cs) + 5000) * 10000 + Math.floor(z / this.cs) + 5000; }
  add(m, k, v) { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); }
  seg(ax, az, bx, bz, kind = 0) {
    const s = { ax, az, bx, bz, kind }, c = this.cs; for (let x = Math.floor((Math.min(ax, bx) - .1) / c); x <= Math.floor((Math.max(ax, bx) + .1) / c); x++) for (let z = Math.floor((Math.min(az, bz) - .1) / c); z <= Math.floor((Math.max(az, bz) + .1) / c); z++) this.add(this.s, (x + 5000) * 10000 + z + 5000, s);
  }
  circ(x, z, r, ref) { const o = { x, z, r, on: true, ref }; this.add(this.c, this.k(x, z), o); return o; }
  // schiebt Kreis heraus, liefert Eindringtiefe
  push(p, r) {
    let hit = 0; const c = this.cs, X = Math.floor(p.x / c), Z = Math.floor(p.z / c);
    for (let it = 0; it < 2; it++) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const k = (X + i + 5000) * 10000 + Z + j + 5000, S = this.s.get(k), C = this.c.get(k);
      if (S) for (const s of S) { const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((p.x - s.ax) * dx + (p.z - s.az) * dz) / (dx * dx + dz * dz || 1))), ox = p.x - s.ax - dx * t, oz = p.z - s.az - dz * t, d = Math.hypot(ox, oz); if (d < r && d > 1e-6) { p.x += ox / d * (r - d); p.z += oz / d * (r - d); hit = Math.max(hit, r - d); } }
      if (C) for (const o of C) { if (!o.on) continue; const ox = p.x - o.x, oz = p.z - o.z, d = Math.hypot(ox, oz), R = r + o.r; if (d < R && d > 1e-6) { p.x += ox / d * (R - d); p.z += oz / d * (R - d); hit = Math.max(hit, R - d); } }
    } return hit;
  }
  ray(ax, az, bx, bz) { // kleinster Anteil 0..1 bis Hauswand
    let best = 1; const c = this.cs, seen = new Set(), n = Math.ceil(Math.hypot(bx - ax, bz - az) / (c * .5)) + 1;
    for (let i = 0; i <= n; i++) { const k = this.k(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (seen.has(k)) continue; seen.add(k); const S = this.s.get(k); if (S) for (const s of S) { if (s.kind) continue; const rx = bx - ax, rz = bz - az, sx = s.bx - s.ax, sz = s.bz - s.az, d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) continue; const t = ((s.ax - ax) * sz - (s.az - az) * sx) / d, u = ((s.ax - ax) * rz - (s.az - az) * rx) / d; if (t > 0 && t < best && u >= 0 && u <= 1) best = t; } }
    return best;
  }
}
