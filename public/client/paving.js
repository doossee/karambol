import * as THREE from 'three';

// Ground that people walk on: slabs, setts, concrete flags and small tiles worked out in the shader in real metres, so no picture repeats.
// The first texture place of these surfaces is metres across and along the street.
// size: one stone; shift: every second row moves by this share; joint: its width; tones: two colours of the stones; vary: how much single stones differ;
// round: height of the edge; big: every how many rows a band of the second tone runs; leaf: fallen leaves per square metre and their colours.
const PAVE = {
  paris: { size: [.62, .42], shift: .37, joint: .007, tones: ['#857f74', '#6d685f'], vary: .16, round: .0025, band: 0, leaf: [.9, '#8a5a22', '#a9822f'] },
  newyork: { size: [1.5, 1.5], shift: 0, joint: .012, tones: ['#827f78', '#6b6863'], vary: .18, round: .003, band: 0, leaf: [.4, '#93601f', '#a8842e'] },
  tokyo: { size: [.30, .30], shift: 0, joint: .006, tones: ['#737270', '#5d5d60'], vary: .10, round: .002, band: 9, leaf: [0, '#000', '#000'] },
  rio: { size: [.085, .075], shift: .5, joint: .010, tones: ['#a29c8e', '#343437'], vary: .18, round: .004, band: 40, leaf: [.25, '#6d6a2e', '#8f7a34'] },
  dubai: { size: [.40, .20], shift: .5, joint: .005, tones: ['#a3917a', '#85735e'], vary: .12, round: .002, band: 8, leaf: [0, '#000', '#000'] },
  samarkand: { size: [.40, .40], shift: 0, joint: .009, tones: ['#9a8d77', '#7d6d5c'], vary: .17, round: .003, band: 6, leaf: [.35, '#8f6a24', '#a98a35'] },
};
const SETT = { size: [.21, .15], shift: .5, joint: .018, tones: ['#77726a', '#575451'], vary: .28, round: .013, band: 0, leaf: [.3, '#7d5a26', '#94752f'] };
const KERB = { size: [.6, 1.1], shift: 0, joint: .010, tones: ['#98938a', '#85807a'], vary: .14, round: .002, band: 0, leaf: [0, '#000', '#000'] };
const SOFT = { size: [900, 900], shift: 0, joint: 0, tones: ['#54524f', '#47464a'], vary: 0, round: 0, band: 0, leaf: [.3, '#7d5a26', '#94752f'] };

const NOISE = `float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return nz(p)*.5+nz(p*2.13+7.)*.27+nz(p*4.31+3.)*.15+nz(p*9.7)*.08;}`;
const v2 = a => `vec2(${a.map(v => v.toFixed(4))})`, col = c => {
  const q = new THREE.Color(c);
  return `vec3(${[q.r, q.g, q.b].map(v => v.toFixed(4))})`;
}, n = v => v.toFixed(4);

// How wet the ground is, 0 dry .. 1 with puddles, and how much sand lies in the joints and corners.
const WET = { tokyo: .85, newyork: .5, paris: .4, rio: .25 }, SAND = { dubai: .55, samarkand: .35, rio: .15 };

function surface(name, k, { wet, sand }) {
  const m = new THREE.MeshStandardMaterial({ roughness: .85, side: 2 });
  m.userData.metric = true;
  m.customProgramCacheKey = () => 'paving-' + name;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;vW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vM;varying vec3 vW;float bump=0.;${NOISE}`)
      .replace('#include <color_fragment>', `vec2 g=vM/${v2(k.size)};float px=max(length(fwidth(vM)),1e-4),row=floor(g.y);g.x+=${n(k.shift)}*mod(row,2.);
        vec2 id=vec2(floor(g.x),row),f=fract(g),e2=min(f,1.-f)*${v2(k.size)};float e=min(e2.x,e2.y)+(nz(vM*31.)-.5)*${n(k.joint * .8)},fine=smoothstep(${n(k.size[1])},${n(k.size[1] * .35)},px),j=${n(k.joint)}*.5;
        float gap=${k.joint ? `smoothstep(j+px*.7,j-px*.7,e)*smoothstep(.07,.012,px)` : '0.'},r1=h2(id+.5),r2=h2(id*1.7+9.);
        vec3 c=mix(${col(k.tones[0])},${col(k.tones[1])},${k.band ? `step(mod(row,${n(k.band)}),.5)*fine*.8+` : ''}r2*.35);c*=1.+(r1-.5)*${n(k.vary * 2)}*fine;
        float big=fb(vW.xz*.09),mid=fb(vW.xz*.7+4.),dirt=smoothstep(.46,.78,mid)*.5+smoothstep(.5,.75,big)*.5;
        c*=mix(1.,.62,dirt*.75)*(.90+.2*nz(vW.xz*13.));c=mix(c,c*vec3(1.06,.98,.86),smoothstep(.4,.7,big));
        c=mix(c,mix(vec3(.030,.028,.025),vec3(.33,.26,.17),${n(sand)}),gap*.82);
        // Trodden gum and drops of oil, close by only.
        vec2 q=vW.xz*2.6,qi=floor(q),qf=fract(q)-.5;float gm=h2(qi+3.),gd=length(qf-(vec2(h2(qi),h2(qi+7.))-.5)*.7);
        c*=1.-.45*step(.52,gm)*smoothstep(.055,.035,gd)*smoothstep(.02,.004,px);
        ${sand ? `float dr=smoothstep(.45,.8,fb(vW.xz*.35+20.))*${n(sand)};c=mix(c,vec3(.40,.30,.19),dr*.75);` : ''}
        ${k.leaf[0] ? `vec2 w=vW.xz*3.1,wi=floor(w);float lh=h2(wi+21.),an=h2(wi+5.)*6.28;vec2 wf=fract(w)-.5-(vec2(h2(wi+1.),h2(wi+2.))-.5)*.5;wf=mat2(cos(an),-sin(an),sin(an),cos(an))*wf;
        float lf=step(lh,${n(k.leaf[0] / 9.6)}*(.3+1.7*smoothstep(.35,.7,fb(vW.xz*.22+50.))))*smoothstep(.16,.13,length(wf*vec2(1.,1.9)));c=mix(c,mix(${col(k.leaf[1])},${col(k.leaf[2])},h2(wi+8.)),lf*.95);` : 'float lf=0.;'}
        bump=(smoothstep(0.,${n(Math.max(.004, k.joint + k.round * 2))},e)*${n(k.round)}+r1*${n(k.round * .8)}+nz(vM*90.)*.0009)*smoothstep(.03,.006,px)+lf*.004;
        float ro=.86-.22*r2*fine;${wet ? `float damp=${n(wet)}*smoothstep(.30,.62,fb(vW.xz*.16+11.)),pool=smoothstep(.60,.68,fb(vW.xz*.16+11.)+(mid-.5)*.25+gap*.04)*${n(wet)};
        c*=1.-.45*max(damp,pool);ro=mix(mix(ro,.42,damp),.05,pool);bump*=1.-pool;` : ''}
        diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=ro;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),R1=cross(sy,normal),R2=cross(normal,sx);float dt=dot(sx,R1)*faceDirection;
        vec3 gr=sign(dt)*(dFdx(bump)*R1+dFdy(bump)*R2);vec3 nb=normalize(abs(dt)*normal-gr);if(abs(dt)>1e-9)normal=nb;}`);
  };
  return m;
}

// Paint on the road: worn where wheels run, never quite white. It is laid over the road and keeps its alpha, which holds the wetness;
// it is pulled a little towards the eye, so it lies on the true height of the road without flicker.
export function overlay(mat, body) {
  Object.assign(mat, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  mat.userData.metric = true;
  mat.customProgramCacheKey = () => 'overlay-' + body;
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;varying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvM=uv;vW=(modelMatrix*vec4(transformed,1.)).xyz;mvPosition.xyz*=.994;gl_Position=projectionMatrix*mvPosition;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vM;varying vec3 vW;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat px=length(fwidth(vW.xz));${body}`);
  };
  return mat;
}
const WORN = `float w=fb(vW.xz*vec2(2.3)+9.)*.62+nz(vW.xz*37.)*.38,k=smoothstep(.70,.52,w+.14*smoothstep(.5,.75,fb(vW.xz*.21)));
  diffuseColor.rgb*=.82+.25*nz(vW.xz*3.1);diffuseColor.a*=mix(k,.80,smoothstep(.03,.12,px))*.92;`;
const TAR = `float w=fb(vW.xz*3.1)*.3;diffuseColor.rgb*=.8+.35*nz(vW.xz*61.)*smoothstep(.05,.01,px)+.1;diffuseColor.a*=.88-w*.5;`;

export function paving(id) {
  const o = { wet: WET[id] || 0, sand: SAND[id] || 0 }, paint = (c, body) => overlay(new THREE.MeshStandardMaterial({ color: c, roughness: .62, side: 2 }), body);
  return {
    mPave: surface('slab-' + id, PAVE[id], o), mSett: surface('sett-' + id, SETT, o), mStone: surface('kerb-' + id, KERB, o), mAsph: surface('tar-' + id, SOFT, o),
    mPaint: paint({ newyork: '#cfcdc4', dubai: '#d9d4c4', samarkand: '#d2ccbb' }[id] || '#cdccc6', WORN), mCycle: paint('#4a6a55', TAR), mPatch: paint('#2c2c2d', TAR),
  };
}
