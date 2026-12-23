// Agujero negro con la luz curvada de verdad: se calcula una vez la trayectoria de cada rayo alrededor de un agujero de Schwarzschild
// y se guarda en una tabla; así el disco se ve entero (delante, por encima y por debajo de la sombra) sin ningún corte, desde cualquier inclinación.
import { THREE } from './kit.js';

const BC = 2.598076, NB = 384, NF = 512, FMAX = Math.PI * 3, XMAX = 7;
let table = null;

/** Tabla [ángulo recorrido, parámetro de impacto] → 1/r (R) y ángulo con que el rayo escapa (G). Medidas en radios de horizonte. */
function bake() {
  if (table) return table;
  const data = new Uint16Array(NB * NF * 2), H = THREE.DataUtils.toHalfFloat, h = FMAX / (NF - 1), SUB = 3, hs = h / SUB, f = (u) => 1.5 * u * u - u;
  for (let j = 0; j < NB; j++) {
    const w = j / (NB - 1), x = w < 0.35 ? -Math.pow((0.35 - w) / 0.35, 2.5) : Math.pow((w - 0.35) / 0.65, 2.5) * XMAX, b = Math.max(0.02, (1 + x) * BC), row = new Float32Array(NF); let u = 0, v = 1 / b, esc = FMAX, dead = 0;
    for (let i = 0; i < NF; i++) {
      row[i] = dead > 0 ? 1.4 : dead < 0 ? -0.3 : u;
      for (let s = 0; s < SUB && !dead; s++) {
        const k1 = f(u), k2 = f(u + (hs / 2) * v), k3 = f(u + (hs / 2) * v + (hs * hs / 4) * k1), k4 = f(u + hs * v + (hs * hs / 2) * k2), un = u + hs * v + (hs * hs / 6) * (k1 + k2 + k3); v += (hs / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
        if (un < 0 && u >= 0 && i > 0) esc = Math.min(esc, (i + (s + u / (u - un)) / SUB) * h); u = un; if (u > 1.4) dead = 1; else if (u < -0.3) dead = -1;
      }
    }
    for (let i = 0; i < NF; i++) { data[(j * NF + i) * 2] = H(row[i]); data[(j * NF + i) * 2 + 1] = H(esc); }
  }
  table = new THREE.DataTexture(data, NF, NB, THREE.RGFormat, THREE.HalfFloatType); table.minFilter = table.magFilter = THREE.LinearFilter; table.needsUpdate = true; return table;
}
export const lensTable = bake;

/**
 * Funciones para un screenLayer. Necesita los uniformes uL (lensTable()), uTime y uHot.
 * hole(q, ti, sky): q en radios de la sombra; ti = seno de la inclinación del disco; devuelve luz y deja en `trans` cuánto fondo pasa y en `bend` el punto del cielo que se ve.
 */
export const GLSL_HOLE = /* glsl */ `
  vec2 lens(float r,float ph){float x=r-1.,w=x<0.?.35-.35*pow(-x,.4):.35+.65*pow(min(x/${XMAX.toFixed(1)},1.),.4);return texture2D(uL,vec2((ph/${FMAX.toFixed(5)}*${NF - 1}.+.5)/${NF}.,(w*${NB - 1}.+.5)/${NB}.)).rg;}
  vec3 heat(float t){vec3 c=mix(vec3(.10,.012,.004),vec3(.92,.20,.03),smoothstep(0.,.34,t));c=mix(c,vec3(1.,.56,.16),smoothstep(.26,.58,t));c=mix(c,vec3(1.,.86,.58),smoothstep(.52,.84,t));return mix(c,vec3(1.,.98,.95),smoothstep(.8,1.25,t));}
  vec4 gas(vec2 d,float R,float g,float fine){
    float w=2.5*pow(R/3.,-1.5),n=0.,s=0.;const float T=7.;
    for(int i=0;i<2;i++){float ph=fract(uTime/T+float(i)*.5),a=w*(ph-.5)*T+float(i)*2.3,k=1.-abs(ph*2.-1.);vec2 e=mat2(cos(a),-sin(a),sin(a),cos(a))*d/R;
      float m=vn(e*2.3+R*vec2(1.55,-1.2)+float(i)*7.)*.46+vn(e*5.6+R*vec2(4.7,3.9))*.30;if(fine>.01)m+=(vn(e*10.+R*vec2(-13.,10.5))*.16+vn(e*17.+R*vec2(29.,-24.))*.10)*fine;else m+=.13;n+=m*k;s+=k;}
    n/=s;float ed=smoothstep(2.62,3.15,R)*smoothstep(12.6,5.2,R),k=smoothstep(.22,.80,n),hot=pow(3.1/R,.95);
    float t=(.26+.86*k)*hot*mix(1.,g,.85)*mix(.72,1.05,uHot)+.05;vec3 c=heat(t)*(.10+1.55*k*k+.42*hot)*pow(g,1.9)*mix(.55,1.,uHot);
    c=c*1.2/(1.+.55*max(c.r,max(c.g,c.b)));return vec4(c,clamp(ed*(.12+1.45*k),0.,.97));}
  vec3 hole(vec2 q,float ti,out float trans,out vec2 bend){
    float r=max(length(q),1e-3),ct=sqrt(1.-ti*ti),px=fwidth(r);vec2 dir=q/r;vec3 sum=vec3(0.);trans=1.;
    float ph=atan(ti,-ct*dir.y);
    for(int i=0;i<3;i++){float p=ph+float(i)*3.14159265;float u=lens(r,p).r;
      if(u>.0785&&u<.385){float R=1./u;vec2 d=R*vec2(sin(p)*dir.x,cos(p)*ct-sin(p)*dir.y*ti);float g=sqrt(max(.05,1.-1.5/R))/(1.+.70710678*pow(R,-1.5)*q.x*${BC.toFixed(4)}*ct)*1.18;
        vec4 a=gas(d,R,g,i==0?1.-smoothstep(.02,.09,px):0.);sum+=a.rgb*a.a*trans*(i==0?1.:i==1?.95:.8);trans*=1.-a.a;}}
    float esc=lens(r,0.).g,de=clamp(esc-3.14159265,0.,1.42);bend=dir*(r-1.7*tan(de));float lit=smoothstep(1.-px*.5,1.012+px,r);
    float wr=max(.012,px*1.1),ring=exp(-pow(abs(r-1.006-wr*.6)/wr,1.6));sum+=vec3(1.,.84,.62)*ring*(.95-.35*dir.x)*uHot*trans;
    trans*=lit;sum+=vec3(1.,.50,.18)*(.055*exp(-max(0.,r-1.)*1.5)*smoothstep(.96,1.2,r)+.05*exp(-abs(q.y)*3.4-max(0.,abs(q.x)-1.6)*.55))*uHot;return sum;}
`;
