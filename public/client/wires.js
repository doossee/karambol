import * as THREE from 'three';

// Overhead wires, strings of bulbs, pennants and washing on a line, all of a track in one draw. A wire is a band that always turns to the
// camera and never gets thinner than a pixel; what is lost in width is taken from its opacity, so distant wires fade instead of flickering.
const WIRE = 0, BULB = 1, RAG = 2;
export class Wires {
  constructor(seen = () => true) {
    Object.assign(this, { seen, p: [], d: [], e: [], c: [], i: [] });
  }
  corner(p, d, e, c) {
    this.p.push(p[0], p[1], p[2]);
    this.d.push(d[0], d[1], d[2]);
    this.e.push(e[0], e[1], e[2], e[3]);
    this.c.push(c.r, c.g, c.b);
    return this.p.length / 3 - 1;
  }
  // From a to b with the given sag in the middle. hang: { kind: 'bulb' | 'pennant' | 'cloth', step in m, cols }, rnd is needed for it.
  add(a, b, { sag = .5, r = .012, col = '#0d0e0f', n = 8, hang = null, rnd = null } = {}) {
    if (!this.seen(a[0], a[1], a[2], 0) && !this.seen(b[0], b[1], b[2], 0))
      return;
    const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t], c = new THREE.Color(col);
    let last = null;
    for (let k = 0; k <= n; k++) {
      const p = at(k / n), q = at(Math.min(1, (k + 1) / n)), o = at(Math.max(0, (k - 1) / n)), d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
      const v = [this.corner(p, d, [-1, 0, r, WIRE], c), this.corner(p, d, [1, 0, r, WIRE], c)];
      if (last)
        this.i.push(last[0], v[0], last[1], last[1], v[0], v[1]);
      last = v;
    }
    if (!hang)
      return;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = Math.floor(len / hang.step), ux = (b[0] - a[0]) / len, uz = (b[2] - a[2]) / len;
    for (let k = 1; k < m; k++) {
      const p = at(k / m), h = new THREE.Color(hang.cols[Math.floor(rnd() * hang.cols.length)]);
      if (hang.kind === 'bulb') {
        const q = [p[0], p[1] - .09, p[2]], v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => this.corner(q, [0, 1, 0], [x, y, .055, BULB], h));
        this.i.push(v[0], v[1], v[2], v[0], v[2], v[3]);
        continue;
      }
      const flag = hang.kind === 'pennant', w = flag ? .15 : .25 + rnd() * .22, t = flag ? .42 : .45 + rnd() * .5, s = rnd() * 6;
      const P = (x, y) => this.corner([p[0] + ux * x, p[1] + y, p[2] + uz * x], [uz, 0, -ux], [s, -y, 0, RAG], h);
      if (flag)
        this.i.push(P(-w, 0), P(w, 0), P(0, -t));
      else {
        const v = [P(-w, 0), P(w, 0), P(w * .96, -t), P(-w * .96, -t)];
        this.i.push(v[0], v[1], v[2], v[0], v[2], v[3]);
      }
    }
  }
  build(scene, lit) {
    if (!this.i.length)
      return null;
    const g = new THREE.BufferGeometry(), pixel = { value: .001 }, time = { value: 0 };
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.d, 3));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(this.e, 4));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.MeshLambertMaterial({
      vertexColors: true, side: 2, transparent: true, forceSinglePass: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uPixel: pixel, uTime: time, uGlow: { value: lit } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 edge;uniform float uPixel,uTime;varying vec4 vEdge;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=edge.w>1.5?normal:vec3(0.,1.,0.);')
        .replace('#include <project_vertex>', `vec3 at=transformed;if(edge.w>1.5)at+=normal*sin(uTime*3.+edge.x+edge.y*4.)*edge.y*.45;
          vec4 mvPosition=modelViewMatrix*vec4(at,1.);float thin=-mvPosition.z*uPixel,wide=max(edge.z,thin*.75),al=edge.z/wide;
          if(edge.w<.5){vec3 q=cross(normalize((modelViewMatrix*vec4(normal,0.)).xyz),mvPosition.xyz);mvPosition.xyz+=normalize(q)*edge.x*wide;}
          else if(edge.w<1.5){mvPosition.xy+=edge.xy*wide*1.6;al=min(1.,al*al*1.4);}else al=1.;
          vEdge=vec4(edge.xy,al,edge.w);gl_Position=projectionMatrix*mvPosition;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vEdge;uniform float uGlow;')
        .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.a=vEdge.z;vec3 glow=vec3(0.);
          if(vEdge.w>.5&&vEdge.w<1.5){float q=length(vEdge.xy);if(q>1.)discard;glow=diffuseColor.rgb*(.35+uGlow*2.8)*smoothstep(1.,.35,q);diffuseColor.a*=smoothstep(1.,.6,q);}`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=glow;');
    };
    const mesh = new THREE.Mesh(g, m), size = new THREE.Vector2();
    mesh.frustumCulled = false;
    mesh.onBeforeRender = (r, s, cam) => {
      const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(size).y;
      pixel.value = 2 / (cam.projectionMatrix.elements[5] * h);
    };
    scene.add(mesh);
    return time;
  }
}
