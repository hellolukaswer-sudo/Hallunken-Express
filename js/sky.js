import * as THREE from 'three';
import { fbmTile } from './util.js';
export const SUN = new THREE.Vector3(-.52, .62, .58).normalize();
export function makeSky(renderer, scene) {
  const S = 512, a = fbmTile(S, 7, 4, 6), d = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) { d[i * 4] = a[i] * 255; d[i * 4 + 3] = 255; } const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { n: { value: t }, sun: { value: SUN }, t: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `varying vec3 d; uniform sampler2D n; uniform vec3 sun; uniform float t; void main(){ vec3 v=normalize(d); float h=max(v.y,0.); vec3 c=mix(vec3(.66,.74,.82),vec3(.13,.30,.62),pow(h,.52)); float s=max(dot(v,sun),0.); c+=vec3(1.,.82,.55)*(pow(s,8.)*.16+pow(s,64.)*.25); c+=vec3(1.,.95,.8)*smoothstep(.9993,.9997,s)*12.;
      if(v.y>.01){ vec2 p=v.xz/(v.y+.12); float q=texture2D(n,p*.11+t*.0015).r*.62+texture2D(n,p*.31+t*.003).r*.38; float cl=smoothstep(.47,.68,q)*smoothstep(.02,.22,v.y); float q2=texture2D(n,(p+sun.xz*.25)*.11+t*.0015).r; c=mix(c,mix(vec3(.72,.75,.8),vec3(1.12,1.08,1.02),clamp(.75+(q-q2)*4.,0.,1.)),cl*.88); }
      c=mix(c,vec3(.503,.590,.672),smoothstep(.05,0.,v.y)); gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>

      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); sky.frustumCulled = false; sky.renderOrder = -1;
  const es = new THREE.Scene(), sk2 = sky.clone(); sk2.scale.setScalar(50); es.add(sk2); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(es, 0, .1, 100).texture; renderer.toneMapping = tm;
  scene.add(sky); scene.environment = env; scene.environmentIntensity = .5; scene.fog = new THREE.Fog('#bccad6', 90, 520); return { sky, mat: m, env };
}
