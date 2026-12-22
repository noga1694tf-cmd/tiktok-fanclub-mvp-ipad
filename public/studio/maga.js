// La Maga: la streamer en 3D. Modelo propio con esqueleto por código, sombreado de anime y tela y cabello con movimiento.
// Todo depende solo del segundo de la animación, así que cualquier instante se puede volver a dibujar igual.
import { THREE } from './kit2d.js';
import { createActing } from './acting.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const B = { hip: 0, chest: 1, head: 2, upR: 3, foR: 4, haR: 5, upL: 6, foL: 7, haL: 8 };
const SLEEVE = 0.085, PALM = { R: V(0.648, -0.7, -0.3), L: V(-0.622, -0.701, -0.348) };

function readModel(buf) {
  const len = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), n = h.n;
  let o = 4 + len;
  const take = (T, k) => { const a = new T(buf, o, n * k); o += a.byteLength; return a; };
  const g = new THREE.BufferGeometry(), put = (name, a, k, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, k, norm));
  put('position', take(Int16Array, 4), 4, true); put('aN', take(Int8Array, 4), 4, true); put('uv', take(Uint16Array, 2), 2, true);
  put('aI', take(Uint8Array, 4), 4, false); put('aW', take(Uint8Array, 4), 4, true); put('aX', take(Uint8Array, 4), 4, true);
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, h.i), 1));
  return { g, h };
}

const VERT = `attribute vec4 aN,aI,aW,aX;uniform mat4 uB[9];uniform vec3 uHair,uHangR,uHangL,uCamP,uTw;uniform vec3 uWr[2],uHd[2],uPn[2];uniform vec2 uCurl;uniform float uTime,uS,uUp,uWind,uFlare,uLine,uPush,uMir,uFloor;varying vec2 vUv;varying vec3 vR,vRN,vN,vW;varying float vVis,vDown;
  mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
  // Dedos: se curvan en arco hacia la palma, cada uno un poco distinto
  void finger(inout vec3 p,inout vec3 n,vec3 w,vec3 d,vec3 m,float curl){vec3 r=p-w,l=cross(d,m);float e=dot(r,d)-.034;if(e<=0.)return;float s=dot(r,l),h=dot(r,m);
    float C=curl*(1.+s*4.)+.10*sin(uTime*1.7+s*70.)*min(1.,abs(curl)+.4);C=abs(C)<.02?.02:C;float L=.052,a=C*e/L,k=L/C,sa=sin(a),ca=cos(a);
    p=w+l*s+d*(.034+k*sa-sa*h)+m*(k*(1.-ca)+ca*h);float nd=dot(n,d),nm=dot(n,m);n=l*dot(n,l)+d*(nd*ca-nm*sa)+m*(nd*sa+nm*ca);}
  void main(){vec3 p=position.xyz*uS,bn=aN.xyz;vUv=uv;vR=p;vRN=aN.xyz;vVis=aN.w;
    if(aX.z<.5&&aX.x<.02){if(dot(vec4(equal(floor(aI+.5),vec4(5.))),aW)>.45)finger(p,bn,uWr[0],uHd[0],uPn[0],uCurl.x);else if(dot(vec4(equal(floor(aI+.5),vec4(8.))),aW)>.45)finger(p,bn,uWr[1],uHd[1],uPn[1],uCurl.y);}
    mat4 M=uB[int(aI.x+.5)]*aW.x+uB[int(aI.y+.5)]*aW.y+uB[int(aI.z+.5)]*aW.z+uB[int(aI.w+.5)]*aW.w;
    vec3 q=(M*vec4(p,1.)).xyz,n=normalize(mat3(M)*bn);
    float h=aX.x,c=aX.y,s=aX.z,an=atan(p.x,p.z-.01),hh=h*h;
    // cabello: onda que baja hacia las puntas, retraso con la cabeza y corriente que lo levanta
    vec3 wv=vec3(sin(uTime*2.1+p.y*19.+p.x*7.),0.,cos(uTime*1.7+p.y*15.))*(.004+.011*uWind);
    q+=wv*h+uHair*hh;q.y+=uUp*hh*(.12+.035*sin(uTime*7.+p.x*40.));q.x+=sign(p.x)*uUp*hh*(.05+.03*sin(uTime*5.+p.y*30.));q.z-=uUp*hh*.03;
    // túnica y falda
    vec2 rd=vec2(sin(an),cos(an));float cc=c*c;q.xz+=rd*(cc*(uUp*(.055+.03*sin(an*5.+uTime*8.))+.006*uWind*sin(an*4.-uTime*2.4+p.y*20.)));q.y+=cc*uUp*(.035+.02*sin(an*3.+uTime*6.));
    // mangas: cuelgan hacia abajo aunque el brazo gire
    vec3 hg=p.x<0.?uHangR:uHangL;q+=hg*s;q+=s*s*vec3(sin(uTime*2.3+p.y*30.),0.,cos(uTime*2.+p.x*30.))*(.004+.012*uWind);
    q.xz+=rd*uFlare*(cc*.075+hh*.05);q.y+=uFlare*(cc*.02+hh*.03);
    float lag=-(uTw.x*h*.9+uTw.y*cc*.62+uTw.z*s*.35);q=ry(lag)*q;n=ry(lag)*n;
    vec4 w=modelMatrix*vec4(q,1.);n=normalize(mat3(modelMatrix)*n);
    vDown=0.;if(uMir>.5){vDown=w.y-uFloor;w.y=2.*uFloor-w.y;n.y=-n.y;w.x+=sin(w.y*9.+uTime*2.)*.03*min(1.,vDown);}
    if(uPush>0.)w.xyz-=normalize(uCamP-w.xyz)*uPush*length(modelMatrix[1].xyz); // la tinta y el forro quedan detrás: no asoman por la tela
    vN=n;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
    if(uLine>0.){vec4 e=projectionMatrix*viewMatrix*vec4(n,0.);vec2 d=e.xy;float l=length(d);gl_Position.xy+=d/max(l,1e-4)*uLine*gl_Position.w*vec2(1.,1.)*smoothstep(0.,.35,l);}
  }`;

const FRAG = `uniform sampler2D uSkin,uFront,uFaces;uniform vec4 uPr;uniform float uPk,uTime,uBlink,uMouth,uPower,uMagic,uLine,uMir,uDim,uFlat,uRim;uniform vec3 uGlow,uKey,uCamP;varying vec2 vUv;varying vec3 vR,vRN,vN,vW;varying float vVis,vDown;
  void main(){
    vec3 rn=normalize(vRN),n=normalize(vN),v=normalize(uCamP-vW);float ins=smoothstep(.0,-.12,dot(n,v));if(dot(n,v)<0.)n=-n;rn.z=abs(rn.z);vec3 c=texture2D(uSkin,vec2(vUv.x,1.-vUv.y)).rgb;
    float k=1./(1.-uPk*vR.z);vec2 d=vec2(uPr.x*vR.x*k+uPr.y,-uPr.z*vR.y*k+uPr.w);
    vec4 f=texture2D(uFront,vec2(d.x/1024.,1.-d.y/1152.));float see=smoothstep(.5,.85,vVis),fw=f.a*smoothstep(.12,.42,rn.z)*see*(1.-smoothstep(.38,.6,distance(f.rgb,c)));c=mix(c,f.rgb,fw);
    if(vR.y<-.09&&abs(vR.x)<.15)c=mix(c,vec3(.13,.30,.30),smoothstep(.12,.2,c.r-c.b)); // bajo la falda solo hay sombra de tela
    float lin=max(smoothstep(.25,.7,-vVis),ins*smoothstep(.2,.32,c.b)*smoothstep(-.14,-.05,c.b-c.r));c=mix(c,vec3(.44,.70,.70),lin*.88); // forro: lo que se ve por dentro va en sombra lisa
    if(uLine>0.){gl_FragColor=vec4(c*vec3(.16,.14,.2)*uDim,1.);return;}
    // cara: dibujos en alta resolución proyectados de frente
    vec2 g=(d-vec2(517.,248.))/112.,u=g*.5+.5;float box=smoothstep(1.,.9,max(abs(g.x),abs(g.y))),face=0.,eye=0.;
    if(box>0.&&vR.y>.15){vec2 q=vec2(clamp(u.x,.004,.996)/3.,1.-clamp(u.y,.004,.996));vec3 a=texture2D(uFaces,q).rgb,b=texture2D(uFaces,q+vec2(1./3.,0.)).rgb,s=texture2D(uFaces,q+vec2(2./3.,0.)).rgb;
      eye=smoothstep(.34,.38,u.y)*smoothstep(.65,.62,u.y);float mo=smoothstep(.70,.73,u.y);vec3 e=mix(a,s,max(eye*uPower,mo*uMouth));
      if(uBlink>.99)e=mix(e,b,eye);
      else if(uBlink>.01){ // párpado a medio camino: baja la piel del ojo cerrado y la raya de pestañas la sigue
        float w=(abs(u.x-.494)-.074)/.144,w1=clamp(w,0.,1.3),k1=max(0.,1.-w1*2.),op=.495+.058*k1*k1,cl=.547+.02*w1-.042*w1*w1,li=mix(op,cl,uBlink),in1=smoothstep(-.12,-.02,w)*smoothstep(1.3,1.12,w);
        e=mix(e,b,in1*smoothstep(op-.014,op-.006,u.y)*smoothstep(li+.004,li-.004,u.y));
        e=mix(e,vec3(.05,.03,.04),in1*smoothstep(.0045+.010*w1,.002+.008*w1,abs(u.y-li))*smoothstep(1.25,1.,w));}
      face=box*smoothstep(.05,.3,rn.z)*see*smoothstep(-.02,.03,vR.z);face=max(face,smoothstep(1.,.93,length((u-vec2(.5,.56))/vec2(.295,.31)))*smoothstep(.05,.07,vR.z)*smoothstep(.18,.42,rn.z));c=mix(c,e,face);eye*=face*uPower*(1.-uBlink)*smoothstep(.12,.3,e.g-e.r);}
    float skin=face*smoothstep(.62,.5,length((u-vec2(.5,.58))*vec2(1.5,1.)));
    // luz de anime: dos tonos, borde de luna y resplandor del círculo desde abajo
    float l=dot(n,uKey),lit=mix(smoothstep(-.06,.02,l),1.,skin*.85);lit=mix(lit*(1.-lin),1.,uFlat);
    float piel=smoothstep(.16,.28,c.r-c.b)*smoothstep(.6,.75,c.r); // la piel en sombra es cálida; la tela y el cabello, azulados
    vec3 o=c*mix(mix(vec3(.40,.47,.66),vec3(.80,.66,.66),piel),vec3(1.02,1.,.97),lit);
    float up=dot(n,normalize(vec3(0.,-.75,.62)));o+=uGlow*uMagic*(smoothstep(.02,.16,up)*.24+.02)*(.3+c*.8);
    float rim=(1.-abs(dot(n,v)))*(1.-lin);o=mix(o,mix(uGlow,vec3(1.),.45),smoothstep(.70,.80,rim)*smoothstep(-.35,.2,n.y+abs(n.x)*.7)*(.35+.4*uMagic)*uRim*(1.-skin));
    o+=uGlow*eye*(.35+.15*sin(uTime*9.));o*=uDim;float al=1.;
    if(uMir>.5){if(vDown<0.)discard;al=.34*exp(-vDown*.55);o*=vec3(.55,.8,.85);}
    gl_FragColor=vec4(o,al);}`;

/** Crea la Maga. pose(t) devuelve la postura; update(t) la aplica. */
export function createMaga({ model, skin, front, faces, order = 10, line = 0.0032, acting }) {
  const { g, h } = readModel(model), J = Object.fromEntries(Object.entries(h.j).map(([k, a]) => [k, V(...a)]));
  const mats = Array.from({ length: 9 }, () => new THREE.Matrix4());
  const u = {
    uB: { value: mats }, uHair: { value: V(0, 0, 0) }, uHangR: { value: V(0, 0, 0) }, uHangL: { value: V(0, 0, 0) }, uTime: { value: 0 }, uS: { value: h.scale }, uUp: { value: 0 }, uWind: { value: 0.3 }, uFlare: { value: 0 }, uTw: { value: V(0, 0, 0) }, uCurl: { value: new THREE.Vector2() },
    uSkin: { value: skin }, uFront: { value: front }, uFaces: { value: faces }, uPr: { value: new THREE.Vector4(...h.proj.slice(0, 4)) }, uPk: { value: h.proj[4] }, uBlink: { value: 0 }, uMouth: { value: 0 }, uPower: { value: 0 }, uMagic: { value: 0 },
    uGlow: { value: V(0.25, 1, 0.9) }, uKey: { value: V(0.45, 0.62, 0.64).normalize() }, uCamP: { value: V(0, 0, 18) }, uDim: { value: 1 }, uFlat: { value: 0 }, uRim: { value: 1 }, uFloor: { value: -4 }
  };
  const mat = (extra, side) => new THREE.ShaderMaterial({ uniforms: { ...u, uLine: { value: 0 }, uPush: { value: 0 }, uMir: { value: 0 }, ...extra }, vertexShader: VERT, fragmentShader: FRAG, side, transparent: true, forceSinglePass: true, depthTest: true, depthWrite: true });
  const group = new THREE.Group(), body = new THREE.Mesh(g, mat({}, THREE.FrontSide)), lining = new THREE.Mesh(g, mat({ uPush: { value: 0.006 } }, THREE.BackSide)), ink = new THREE.Mesh(g, mat({ uLine: { value: line }, uPush: { value: 0.0085 } }, THREE.BackSide)), mirror = new THREE.Mesh(g, mat({ uMir: { value: 1 } }, THREE.DoubleSide));
  for (const [m, o] of [[mirror, -2], [body, 0], [lining, 0.5], [ink, 1]]) { m.renderOrder = order + o; m.frustumCulled = false; group.add(m); }

  // ---- actuación
  const chain = (s) => ({ up: J['el' + s].clone().sub(J['sh' + s]), fo: J['wr' + s].clone().sub(J['el' + s]), ha: J['fi' + s].clone().sub(J['wr' + s]) });
  const rest = { R: chain('R'), L: chain('L') };
  for (const s of ['R', 'L']) { const d = rest[s].ha.clone().normalize(), m = PALM[s].clone(); rest[s].palm = m.addScaledVector(d, -m.dot(d)).normalize(); }
  Object.assign(u, { uWr: { value: [J.wrR, J.wrL] }, uHd: { value: ['R', 'L'].map((s) => rest[s].ha.clone().normalize()) }, uPn: { value: [rest.R.palm, rest.L.palm] } });
  for (const m of [body, lining, ink, mirror]) Object.assign(m.material.uniforms, { uWr: u.uWr, uHd: u.uHd, uPn: u.uPn });
  const act = createActing({ J, rest, ...acting });

  // Hacia dónde cae la manga con el antebrazo en esta postura
  const down = V(0, 0, 0), rd = V(0, 0, 0), rn = V(0, 0, 0);
  function hang(s, a, out) {
    const f = a['fore' + s]; down.set(0, -1, 0).addScaledVector(f, f.y); if (down.lengthSq() < 0.02) down.set(0, -0.2, 0.3); down.normalize();
    rn.copy(rest[s].fo).normalize(); rd.set(0, -1, 0).addScaledVector(rn, rn.y).normalize().applyQuaternion(a['qf' + s]);
    return out.copy(down).sub(rd).multiplyScalar(SLEEVE).add(a['sleeve' + s]);
  }

  return {
    group, u, body, lining, ink, mirror, act,
    /** extra: sumas puntuales al cuerpo ({ nod, lean..., shake }) */
    update(t, extra) {
      const a = act.sample(t, extra);
      for (const [k, i] of Object.entries(B)) mats[i].copy(a[k]);
      u.uHair.value.copy(a.hair); u.uTw.value.copy(a.twist); u.uFlare.value = Math.min(1.2, Math.abs(a.spin) / 8);
      hang('R', a, u.uHangR.value); hang('L', a, u.uHangL.value); u.uCurl.value.set(a.curlR, a.curlL);
      group.rotation.y = a.yaw; u.uTime.value = t;
      return a;
    }
  };
}
export const vec = V;
