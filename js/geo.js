import * as THREE from 'three';
import { LAY } from './textures.js';
// Geometrie-Sammler fuer das Stadtmaterial (Textur-Array)
export class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.l = []; this.c = []; }
  tri(a, b, c, ua, ub, uc, lay, col, n) {
    if (!n) { const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2]; const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2, L = Math.hypot(nx, ny, nz) || 1; n = [nx / L, ny / L, nz / L]; }
    for (const [q, w] of [[a, ua], [b, ub], [c, uc]]) { this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.u.push(w[0], w[1]); this.l.push(lay); this.c.push(col[0], col[1], col[2]); }
  }
  quad(a, b, c, d, ua, ub, uc, ud, lay, col) { this.tri(a, b, c, ua, ub, uc, lay, col); this.tri(a, c, d, ua, uc, ud, lay, col); }
  // Wand a->b (Karten-Umlauf), Aussenseite = (dz,-dx)
  wall(ax, az, bx, bz, y0, y1, u0, u1, v0, v1, lay, col) { this.quad([bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz], [u0, v1], [u1, v1], [u1, v0], [u0, v0], lay, col); }
  plain(ax, az, bx, bz, y0, y1, lay, col, s = 4) { const L = Math.hypot(bx - ax, bz - az), o = (ax * .37 + az * .21) % 1; this.wall(ax, az, bx, bz, y0, y1, o, o + L / s, -y1 / s, -y0 / s, lay, col); }
  // Quader: Mitte unten, Richtung (dx,dz)=Laengsachse
  box(x, y, z, w, h, d, lay, col, dx = 1, dz = 0, s = 4) {
    const P = (a, b) => [x + dx * a - dz * b, z + dz * a + dx * b], c = [P(-w / 2, -d / 2), P(w / 2, -d / 2), P(w / 2, d / 2), P(-w / 2, d / 2)];
    for (let i = 0; i < 4; i++) this.plain(c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1], y, y + h, lay, col, s);
    const q = c.map(a => [a[0], y + h, a[1]]), U = a => [a[0] / s, a[2] / s]; this.quad(q[3], q[2], q[1], q[0], U(q[3]), U(q[2]), U(q[1]), U(q[0]), lay, col);
    if (y > 1.9) { const b = c.map(a => [a[0], y, a[1]]); this.quad(b[0], b[1], b[2], b[3], U(b[0]), U(b[1]), U(b[2]), U(b[3]), lay, col); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('auv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('lay', new THREE.Float32BufferAttribute(this.l, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); return g;
  }
}
// Rundumbild der Umgebung fuer Spiegelungen in Fenstern
export const REFL = { value: null };
export function cityMaterial(A) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1 });
  m.onBeforeCompile = s => {
    s.uniforms.aCol = { value: A.col }; s.uniforms.aNor = { value: A.nor }; s.uniforms.aOrm = { value: A.orm }; s.uniforms.uCub = REFL;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 auv; attribute float lay; varying vec2 vA; varying float vL; varying float vH; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=auv; vL=lay; vH=position.y; vWp=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray aCol,aNor,aOrm; uniform samplerCube uCub; varying vec2 vA; varying float vL; varying float vH; varying vec3 vWp; vec3 gOrm;`)
      .replace('#include <color_fragment>', `vec3 q=vec3(vA,floor(vL+.5)); gOrm=texture(aOrm,q).rgb; vec3 tc=texture(aCol,q).rgb; diffuseColor.rgb=tc*mix(vec3(1.),vColor.rgb,gOrm.r); diffuseColor.rgb*=mix(.62,1.,smoothstep(0.,1.6,vH));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(gOrm.g,.06);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gOrm.b;')
      .replace('#include <normal_fragment_maps>', `vec3 nm=texture(aNor,q).xyz*2.-1.; vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vA),s1=dFdy(vA); vec3 a1=cross(q1,normal),a0=cross(normal,q0);
        vec3 T=a1*s0.x+a0*s1.x, Bb=a1*s0.y+a0*s1.y; float dt=max(dot(T,T),dot(Bb,Bb)); float sc=dt==0.?0.:inversesqrt(dt); normal=normalize(mat3(T*sc,Bb*sc,normal)*nm);`)
      .replace('#include <emissivemap_fragment>', `float gls=smoothstep(.32,.14,gOrm.g)*(1.-gOrm.b); if(gls>.01){ vec3 gn=normalize(normal+vec3(sin(vWp.y*3.1+vWp.x*1.7),sin(vWp.x*2.3+vWp.z*2.9),0.)*.022); vec3 ve=normalize(vViewPosition); vec3 rr=inverseTransformDirection(reflect(-ve,gn),viewMatrix); float fr=.10+.90*pow(1.-clamp(dot(ve,gn),0.,1.),3.5); totalEmissiveRadiance+=textureCube(uCub,rr).rgb*fr*gls*.85; }`);
  }; return m;
}
export { LAY };
