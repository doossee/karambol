import * as THREE from 'three';

// What the things of the street are made of. One shader draws them all: every corner of a shape carries the number of its substance,
// its own colour and the shade it stands in; every copy carries its paint, dirt, look of the prints and the pieces it wears.
// The order is that of KINDS in art/street_kit.py. rough, metal, glow, way of drawing (see the shader).
const PLAIN = 0, COAT = 1, CLEAR = 2, PRINT = 3, LIT = 4, CLOTH = 5, WIRE = 6, NET = 7, WOOD = 8, STONE = 9, LEAF = 10, LAMP = 11, FLAG = 13;
const KINDS = {
  matte: [.88, 0, 0, PLAIN], satin: [.5, 0, 0, PLAIN], gloss: [.2, 0, 0, PLAIN], paint: [.09, 0, 0, COAT], tint: [.5, 0, 0, COAT], steel: [.36, .85, 0, PLAIN],
  chrome: [.12, 1, 0, PLAIN], iron: [.55, .3, 0, PLAIN], rubber: [.86, 0, 0, PLAIN], glass: [.04, 0, 0, CLEAR], paint2: [.12, 0, 0, COAT], wood: [.72, 0, 0, WOOD],
  stone: [.9, 0, 0, STONE], cloth: [.94, 0, 0, CLOTH], leaf: [.62, 0, 0, LEAF], lamp: [.12, 0, 2.6, LIT], neon: [.4, 0, 1.6, PLAIN], red: [.14, 0, 0, PLAIN],
  amber: [.14, 0, 0, PLAIN], sigR: [.3, 0, 1, LAMP], sigA: [.3, 0, 2, LAMP], sigG: [.3, 0, 3, LAMP], print: [.42, 0, 0, PRINT], light: [.3, 0, 1.15, LIT],
  white: [.6, 0, 0, PLAIN], pane: [.05, 0, 0, PLAIN], mesh: [.5, .5, 0, WIRE], veil: [.95, 0, 0, NET], flag: [.85, 0, 0, FLAG], dye: [.94, 0, 0, CLOTH], dye2: [.94, 0, 0, CLOTH],
};
const LOOKS = Object.values(KINDS).map(k => new THREE.Vector4(...k));
// The number of a substance, as corners carry it.
export const KIND = Object.fromEntries(Object.keys(KINDS).map((k, i) => [k, i]));
export const SEEN_THROUGH = new Set(['glass', 'mesh', 'veil'].map(k => Object.keys(KINDS).indexOf(k)));
// Puts panes, nets and wire behind everything else of a shape, so that they are drawn over what is seen through them. Tells if there are any.
export function seenThrough(g) {
  if (g.userData.clear !== undefined)
    return g.userData.clear;
  const k = g.attributes.kind, solid = [], clear = [], ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3)
    (SEEN_THROUGH.has(k.getX(ix[i])) ? clear : solid).push(ix[i], ix[i + 1], ix[i + 2]);
  if (clear.length)
    g.index.array.set(solid.concat(clear));
  return g.userData.clear = clear.length > 0;
}

// The triangles of a shape that shine after dark, coloured by the light they give; null when there are none.
export function shining(g) {
  const { kind, color, position } = g.attributes, ix = g.index.array, list = [], tone = [];
  for (let i = 0; i < ix.length; i++) {
    const k = ix[i - i % 3], look = LOOKS[kind.getX(k)];
    if (kind.getY(k) > .5 || look.w !== LIT && !(look.w === PLAIN && look.z))
      continue;
    list.push(position.getX(ix[i]), position.getY(ix[i]), position.getZ(ix[i]));
    tone.push(...[color.getX(ix[i]), color.getY(ix[i]), color.getZ(ix[i])].map(v => v * v * look.z));
  }
  if (!list.length)
    return null;
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
  o.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  o.computeVertexNormals();
  return o;
}

// kind: substance, part, print, and in joined shapes the height of the ground under the thing, decimetres.
// iA: paint rgb, dirt. iB: second paint rgb, number of the copy 0..1 (chooses among prints, shifts the time of flags and signals).
// iF: pieces worn (one bit per part), angle of the open door, its hinge x and z.
export const DATA = ['iA', 'iB', 'iF'];
// Cloth, by the number of its print: 20 is held up at both ends, 21 hangs on a bent rod, 22 flies from a pole or hangs from one that leans.
const SHAPE = `attribute vec4 kind,iA,iB,iF;uniform float uTime;
// How far the wind moves a point of a flat cloth. q: its place, 0..1 from the pole and from below; w: time, another one for every copy.
vec3 blown(vec2 q,float w,bool leans){
  float low=1.-q.y,gust=.5+.5*sin(w*.13+2.*sin(w*.071)),a,b;
  if(kind.z<20.5){a=w*.8-q.x*6.;return 4.*q.x*(1.-q.x)*vec3(0.,-.05-.02*sin(a),(.05+.07*low)*sin(a));}
  if(kind.z<21.5){
    // The upper edge follows the bend of the rod to its tip.
    if(low<.02)return q.x*vec3(.27,.48-.44*q.x,0.);
    a=q.y*7.+q.x*2.2-w*.9;b=q.y*13.+q.x*3.-w*1.5;
    return q.x*min(1.,.2+low*2.)*vec3(-(.04+.05*sin(a+1.))*(.4+.6*low),.03*sin(b)-q.x*(.05+.13*low),(.09+.11*low)*sin(a)+.035*sin(b)+q.x*(.05+.13*low)*sin(w*.17));
  }
  if(leans){a=q.x*7.-w*.8+low*2.;b=q.x*12.-w*1.3-low*3.;return low*vec3(.05*sin(a+1.),.03*sin(b),.13*sin(a)+.05*sin(b));}
  // Its own weight bends it down along an arc, more at the upper edge; the shorter way through the waves draws the free end in.
  float bend=mix(1.10,.46,gust)*(.72+.45*q.y),turn=bend*q.x;
  a=q.x*8.2-w+1.5*low;b=q.x*12.5-w*1.63+2.6*q.y;
  return vec3(2.4*(sin(turn)/bend*(1.-.13*q.x)-q.x),2.4*(cos(turn)-1.)/bend+q.x*(.07*sin(a-1.2)+.04*sin(b+.8)),q.x*(1.6-.6*q.x)*(.20*sin(a)+.06*sin(b)));
}
vec3 worn(vec3 p,inout vec3 n,float mode){float k=kind.y;
  if(k>.5&&mod(floor(iF.x/exp2(k-1.)),2.)<.5)return vec3(0.);
  if(k>2.5&&k<3.5&&iF.y!=0.){float s=sin(iF.y),c=cos(iF.y);mat2 t=mat2(c,-s,s,c);p.xz=t*(p.xz-iF.zw)+iF.zw;n.xz=t*n.xz;}
  if(mode>${FLAG - .5}){
    bool leans=kind.z>21.5&&p.y-kind.w*.1<6.;float w=uTime*5.+iB.w*40.;
    vec3 along=kind.z<20.5?vec3(2.6,0.,0.):kind.z<21.5?vec3(.84,0.,0.):leans?vec3(-1.33,-1.06,0.):vec3(2.4,0.,0.);
    float high=kind.z<20.5?.82:kind.z<21.5?3.27:leans?1.15:1.55;
    vec3 o=blown(uv,w,leans),u=along*.04+blown(uv+vec2(.04,0.),w,leans)-o,v=vec3(0.,high*.04,0.)+blown(uv+vec2(0.,.04),w,leans)-o,f=cross(u,v);
    p+=o;n=normalize(dot(f,n)<0.?-f:f);
  }
  return p;}`;

// The two glasses of the old street lantern (lantern() in art/street_things.py: six panes, .84 m beside the post) before night falls:
// pale panes that mirror the sky, each a little differently, between iron bars, and behind them a small flame. m: metres in a pixel.
const LANTERN = `void lantern(inout vec3 c,inout vec3 glow,inout float ro,inout float me,float m){
  vec2 p=vec2(abs(vRest.x)-.84,vRest.z);float t=(vRest.y-3.69)/.46,R=.21*mix(.62,.98,t);
  if(abs(t-.5)>.6||length(p)>.24)return;
  float a=atan(p.y,p.x)*.95493,no=floor(a),s=tan((fract(a)-.5)*1.0472)*R*.866,w=max(.011,m*.42),e=m*.5+.001;
  float edge=min(min(R*.5-abs(s),abs(t-.74)*.46+.004),min(t,1.-t)*.46-.006),bar=1.-smoothstep(w-e,w+e,edge);
  float lean=s*.9+(t-.5)*.46,streak=smoothstep(.035,.0,abs(lean-.05+.09*sin(no*2.4)))*.5+smoothstep(.02,.0,abs(lean+.05+.05*sin(no*4.1)))*.3;
  float sky=mix(.50,1.05,smoothstep(.05,1.,t+.16*sin(no*2.1)))*(.80+.20*sin(no*1.7+1.))+streak*.35;
  vec2 f=vec2(s/.030,(t-.40)/.17);float flame=exp(-dot(f,f)),haze=exp(-dot(f,f)*.10);
  c=mix(vec3(.44,.50,.58)*sky,vec3(.012,.013,.015),bar);
  glow=(vec3(1.,.66,.34)*(flame*1.5+haze*.16)*uLit+vec3(.30,.36,.45)*sky*.32)*(1.-bar);
  ro=mix(.09,.5,bar);me=mix(.25,.3,bar);}`;

export function stuff({ night = false, dusk = false, sheet, cells }) {
  const time = { value: 0 };
  const uniforms = { uTime: time, uLook: { value: LOOKS }, uSheet: { value: sheet }, uCell: { value: cells.map(c => new THREE.Vector4(...c.at)) }, uGrid: { value: cells.map(c => new THREE.Vector4(...c.grid)) }, uLit: { value: night ? 1 : dusk ? .55 : 0 } };
  const make = clear => {
    const mat = new THREE.MeshStandardMaterial({ side: 2, vertexColors: true });
    mat.customProgramCacheKey = () => 'stuff' + clear;
    if (clear)
      // The larger alpha stays in the picture, for a small one would read as a wet road.
      Object.assign(mat, { transparent: true, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        ${SHAPE}uniform vec4 uLook[${LOOKS.length}],uCell[${cells.length}],uGrid[${cells.length}];
        flat varying vec4 vLook,vRect;varying vec4 vTone;varying vec3 vRest;varying vec2 vPlace;flat varying vec3 vCopy;`)
        .replace('#include <beginnormal_vertex>', 'int kd=int(kind.x+.5);vec4 lk=uLook[kd];vec3 objectNormal=normal,moved=worn(position,objectNormal,lk.w);')
        .replace('#include <begin_vertex>', `vec3 transformed=moved;vRest=vec3(position.x,position.y-kind.w*.1,position.z);vLook=lk;vCopy=vec3(iB.w,iA.w,kind.z);
        vec3 tn=color.rgb*color.rgb;if(kd==3||kd==4||kd==29)tn*=iA.rgb;else if(kd==10||kd==30)tn*=iB.rgb;vTone=vec4(tn,color.a);vPlace=uv;
        vec4 ce=uCell[int(kind.z+.5)],gr=uGrid[int(kind.z+.5)];float no=floor(fract(iB.w*7.31+kind.y*.37)*gr.x*gr.y);
        if(gr.w>.5)no=floor(iB.w*gr.x*gr.y);vRect=vec4(ce.xy+vec2(mod(no,gr.x),floor(no/gr.x))*ce.zw/gr.xy,ce.zw/gr.xy);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uSheet;uniform float uTime,uLit;flat varying vec4 vLook,vRect;varying vec4 vTone;varying vec3 vRest;varying vec2 vPlace;flat varying vec3 vCopy;
        float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
        float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
        vec3 sheetAt(vec2 u){return texture2D(uSheet,vRect.xy+clamp(u,.006,.994)*vRect.zw).rgb;}
        ${LANTERN}`)
        .replace('#include <color_fragment>', `vec3 c=vTone.rgb,glow=vec3(0.);float md=vLook.w,ro=vLook.x,me=vLook.y,al=1.,wide=length(fwidth(vRest));
        // Seen from behind? A plate is bare there, on a flag the words are turned round.
        bool away=dFdx(vPlace.x)*dFdy(vPlace.y)<dFdx(vPlace.y)*dFdy(vPlace.x);
        if(md>.5&&md<1.5){float d=vCopy.y*smoothstep(1.15,.12,vRest.y+.25*n3(vRest*vec3(2.,5.,2.)));d=clamp(d+vCopy.y*.35*n3(vRest*1.7),0.,1.);c=mix(c,vec3(.17,.145,.115),d*.72);ro=mix(ro,.8,d);}
        ${clear ? `else if(md>1.5&&md<2.5){float f=pow(max(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),0.),4.);al=mix(.38,.96,f)+vCopy.y*.12;c*=.10;}
        else if(md>5.5&&md<6.5){vec2 g=vPlace*16.*vec2(6.,5.),e=fwidth(g),l=smoothstep(.10+e*.5,.10-e*.5,abs(fract(g)-.5)-.0);al=mix(max(l.x,l.y),.24,smoothstep(.25,.7,max(e.x,e.y)));}
        else if(md>6.5&&md<7.5){al=.86;c*=.75+.5*n3(vRest*vec3(1.3,.6,1.));}` : ''}
        else if(md>2.5&&md<3.5)c*=away?vec3(.3):sheetAt(vPlace);
        else if(md>12.5){
          c*=sheetAt(away?vec2(1.-vPlace.x,vPlace.y):vPlace)*(.93+.14*n3(vec3(vPlace*vec2(5.,9.),vCopy.x*9.)));
          // Metres from the pole: there the cloth ends in a sleeve of canvas with a seam.
          float pole=vCopy.z<20.5?min(vPlace.x,1.-vPlace.x)*2.6:vCopy.z<21.5?vPlace.x*.84:vRest.y<6.?(1.-vPlace.y)*1.15:vPlace.x*2.4,soft=fwidth(pole);
          c=mix(c,vec3(.56,.53,.46)*(.85+.3*n3(vRest*vec3(30.,14.,30.))),smoothstep(.075+soft,.075-soft,pole));
          c*=1.-.5*smoothstep(.006+soft,.006,abs(pole-.080))*min(1.,.012/soft);
        }
        else if(md>3.5&&md<4.5){if(vCopy.z>.5)c*=sheetAt(vPlace);glow=c*vLook.z*uLit;c*=1.-.6*uLit;if(vLook.z>2.&&uLit<.9)lantern(c,glow,ro,me,wide);}
        else if(md>10.5&&md<11.5){float w=vCopy.z>.5?1.:0.,t=mod(uTime+vCopy.x*26.+w*13.,26.),on=t<11.?3.:t<13.?2.:1.;if(w>.5&&on==2.)on=1.;
          if(abs(on-vLook.z)<.5){glow=(vLook.z<1.5?vec3(1.,.05,.03):vLook.z<2.5?vec3(1.,.42,.03):vec3(.05,1.,.42))*(w>.5?.9:1.5+uLit*.8);c*=.3;}else c*=.55;}
        else if(md>7.5&&md<8.5){float g=n3(vRest*vec3(3.,46.,46.))*.6+n3(vRest*vec3(9.,110.,110.))*.4;c*=mix(1.,.62+.76*g,smoothstep(.03,.008,wide));}
        else if(md>8.5&&md<9.5){float g=n3(vRest*9.)*.5+n3(vRest*47.)*.5;c*=mix(1.,.74+.52*g,smoothstep(.05,.012,wide));}
        else if(md>4.5&&md<5.5)c*=.90+.2*n3(vRest*vec3(4.,1.5,4.));
        else if(md>9.5&&md<10.5){float g=n3(vRest*11.)*.55+n3(vRest*31.)*.45;c*=.45+1.1*g;c+=c*vec3(.5,.35,0.)*smoothstep(.62,.9,g);}
        if(vLook.z>1.5&&md<.5){vec3 q=vCopy.z>.5?sheetAt(vPlace):vec3(1.);glow=c*q*vLook.z;c*=q*.2;}
        diffuseColor=vec4(c,al);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=ro;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=me;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=glow;')
        // The sun shines through the cloth of a flag.
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        #if NUM_DIR_LIGHTS > 0
          if(vLook.w>12.5)reflectedLight.directDiffuse+=directLight.color*max(0.,-dot(normal,directLight.direction))*.55*BRDF_Lambert(diffuseColor.rgb);
        #endif`)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vTone.a;reflectedLight.indirectSpecular*=vTone.a*(md>.5&&md<1.5?2.1-ro:md>1.5&&md<2.5?1.5:vTone.a);reflectedLight.directDiffuse*=.4+.6*vTone.a;');
    };
    return mat;
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: 2 });
  depth.customProgramCacheKey = () => 'stuff-shadow';
  depth.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: time, uLook: uniforms.uLook });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SHAPE}uniform vec4 uLook[${LOOKS.length}];`)
      .replace('#include <begin_vertex>', 'vec3 nn=normal,transformed=worn(position,nn,uLook[int(kind.x+.5)].w);');
  };
  return { solid: make(false), clear: make(true), depth, time };
}
