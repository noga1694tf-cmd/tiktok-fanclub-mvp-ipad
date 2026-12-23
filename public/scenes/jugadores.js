// Futbolistas de cuerpo entero con movimientos capturados de personas reales (Mixamo): se mezclan, se visten y dejan su sombra en el césped.
import { THREE } from './kit.js';
import { clone } from '/vendor/three/examples/jsm/utils/SkeletonUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
const plana = (t) => { if (t && t.flipY) { t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; } return t; };

/** Copia de un movimiento girada sobre el suelo (radianes), para que dos carreras apunten al mismo sitio y se puedan mezclar. */
export function girado(clip, ang) {
  const c = clip.clone(), q = new THREE.Quaternion().setFromAxisAngle(Y, ang), a = new THREE.Quaternion(), v = V();
  for (const tr of c.tracks) {
    if (tr.name === 'Hips.quaternion') { const o = new Float32Array(tr.values.length); for (let i = 0; i < o.length; i += 4) a.fromArray(tr.values, i).premultiply(q).toArray(o, i); tr.values = o; }
    if (tr.name === 'Hips.position') { const o = new Float32Array(tr.values.length); for (let i = 0; i < o.length; i += 3) v.fromArray(tr.values, i).applyQuaternion(q).toArray(o, i); tr.values = o; }
  }
  return c;
}

/**
 * modelo: escena con sus movimientos · kit: textura del uniforme · nor: relieve de la tela · tono: color por el que se multiplica la piel de las piernas
 * cara: textura de cabeza y manos (modelo del arquero) · piel: su color, o cuánto aclararla si es un número hasta 4 · pelo: transparencia del pelo · melena: su color · guantes: grosor de los guantes en metros
 * dorsal: { tex, x, y, w, h } estampa en la espalda, en 0…1 de la textura del uniforme · clips: movimientos extra { nombre: clip }
 * pon([{ c: nombre, t, w, x, z }]) coloca la postura: t segundos del movimiento, w su peso, x/z dónde está su origen (metros).
 */
export function jugador(modelo, { kit, nor, tono = 0xffffff, piel = 0xffffff, cara = null, pelo = null, guantes = 0, dorsal = null, clips = {}, melena = 0x1c130d, orden = 10, borde = 0x9c8a7c }) {
  const root = clone(modelo), huesos = {}, mats = [], mallas = [], rim = { value: new THREE.Color(borde) };
  for (const t of [kit, nor, cara, pelo]) plana(t);
  const mat = (o, extra = '', key = '') => {
    const m = new THREE.MeshStandardMaterial({ metalness: 0, envMapIntensity: 0.42, ...o });
    m.onBeforeCompile = (s) => {
      s.uniforms.uRim = rim; if (dorsal) { s.uniforms.uDor = { value: dorsal.tex }; s.uniforms.uDr = { value: new THREE.Vector4(dorsal.x, dorsal.y, dorsal.w / 2, dorsal.h / 2) }; }
      if (key === 'g') { s.uniforms.uGu = { value: guantes }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGu;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=normal*uGu;'); }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uRim;${key === 'd' ? 'uniform sampler2D uDor;uniform vec4 uDr;' : ''}`).replace('#include <map_fragment>', `#include <map_fragment>\n${extra}`)
        // Contraluz de los focos: recorta la silueta contra el estadio
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uRim*(.12+.88*smoothstep(.0,.35,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))))*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.2)*(.25+.75*clamp(normal.y*.7+.5,0.,1.));');
    };
    m.customProgramCacheKey = () => `jugador-${key}`; mats.push(m); return m;
  };
  const tela = mat({ map: kit, normalMap: nor, normalScale: new THREE.Vector2(1.15, -1.15), roughness: 0.74 }, dorsal ? '{vec2 q=(vMapUv-uDr.xy)/uDr.zw;if(max(abs(q.x),abs(q.y))<1.){vec4 k=texture2D(uDor,vec2(q.x*.5+.5,.5-q.y*.5));diffuseColor.rgb=mix(diffuseColor.rgb,k.rgb*clamp(.62+diffuseColor.r*.62,.7,1.06),k.a);}}' : '', dorsal ? 'd' : 't');
  const M = { ropa: tela, piel: () => mat({ map: kit, normalMap: nor, normalScale: new THREE.Vector2(0.8, -0.8), roughness: 0.58, color: piel }, '', 'p'), piernas: () => mat({ map: kit, normalMap: nor, normalScale: new THREE.Vector2(0.8, -0.8), roughness: 0.58, color: tono }, '', 'p'), cabeza: () => mat({ map: cara, roughness: 0.55, color: typeof piel === 'number' && piel <= 4 ? new THREE.Color(piel, piel, piel) : piel }, '', 'p'), manos: () => (guantes ? mat({ map: cara, roughness: 0.7 }, '', 'g') : mat({ map: kit, color: tono, roughness: 0.6 }, 'diffuseColor.rgb=diffuse*vec3(.62,.42,.33);', 'm')), pelo: () => mat({ color: melena, alphaMap: pelo, alphaTest: 0.32, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.62 }, '', 'h') };
  root.traverse((o) => { if (o.isBone) huesos[o.name] = o; if (o.isSkinnedMesh) { const m = M[o.name]; o.material = typeof m === 'function' ? m() : m; o.frustumCulled = false; o.renderOrder = orden; mallas.push(o); } });
  const mx = new THREE.AnimationMixer(root), acc = {}; for (const c of [...modelo.animations, ...Object.entries(clips).map(([n, c]) => { const k = c.clone(); k.name = n; return k; })]) { const a = mx.clipAction(c); a.play(); a.setEffectiveWeight(0); acc[c.name] = a; }
  const pon = (L) => {
    let x = 0, z = 0, s = 0; for (const k in acc) acc[k].setEffectiveWeight(0);
    for (const e of L) { const a = acc[e.c], d = a.getClip().duration, w = e.w ?? 1; if (w <= 0) continue; s += w; a.time = e.fijo ? Math.min(d - 1e-4, Math.max(0, e.t)) : ((e.t % d) + d) % d; a.setEffectiveWeight(w); x += (e.x || 0) * w; z += (e.z || 0) * w; }
    mx.update(0); if (s) desvio.set(x / s, 0, z / s);
  };
  const desvio = V(), grupo = new THREE.Group(); grupo.add(root);
  grupo.userData = { huesos, mallas, mats, dura: (n) => acc[n].getClip().duration, clip: (n) => acc[n].getClip(), pon: (L) => { pon(L); root.position.copy(desvio); }, donde: (n, o = V()) => huesos[n].getWorldPosition(o), dispose() { for (const m of mats) m.dispose(); mx.stopAllAction(); mx.uncacheRoot(root); } };
  return grupo;
}

/**
 * Sombras de los focos: los jugadores se aplastan contra el césped siguiendo dos luces y se pintan en una textura que lee el césped:
 * rojo y verde son las dos sombras, azul el contacto de lo que está cerca del suelo.
 * dibuja(renderer, x, z) la centra ahí; el césped usa uSo (textura) y uSc (x, z, lado).
 */
export function sombras(jugadores, { suelo, lado = 30, res = 512, luces = [[-0.75, 1, 0.5], [0.95, 1, 0.35]] }) {
  const rt = new THREE.WebGLRenderTarget(res, res, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), esc = new THREE.Scene(), cam = new THREE.Camera(), caja = { value: new THREE.Vector3(0, 0, lado) }, fondo = new THREE.Color();
  const mats = [...luces, [0, 1, 0]].map((l, i) => new THREE.ShaderMaterial({ uniforms: { uL: { value: V(...l) }, uC: caja, uG: { value: suelo }, uK: { value: V(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0) } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nuniform vec3 uL,uC;uniform float uG;varying float vH;void main(){\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvec3 w=(modelMatrix*vec4(transformed,1.)).xyz;float h=max(0.,w.y-uG);vH=h;w.xz-=uL.xz/uL.y*h;gl_Position=vec4((w.x-uC.x)/uC.z*2.,-(w.z-uC.y)/uC.z*2.,0.,1.);}', fragmentShader: 'uniform vec3 uK;varying float vH;void main(){gl_FragColor=vec4(uK*vec3(1.,1.,exp(-vH*.75)),1.);}' }));
  const copias = jugadores.map((j) => j.userData.mallas.filter((m) => m.name !== 'pelo').flatMap((m) => mats.map((q) => { const s = new THREE.SkinnedMesh(m.geometry, q); s.bind(m.skeleton, m.bindMatrix); s.frustumCulled = false; esc.add(s); return s; })));
  return { tex: rt.texture, caja, dibuja(r, x, z) { caja.value.x = x; caja.value.y = z; jugadores.forEach((j, i) => { const v = j.visible; if (v) j.updateMatrixWorld(true); for (const s of copias[i]) s.visible = v; }); const old = r.getRenderTarget(), al = r.getClearAlpha(); r.getClearColor(fondo); r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(esc, cam); r.setRenderTarget(old); r.setClearColor(fondo, al); }, dispose() { rt.dispose(); mats.forEach((m) => m.dispose()); } };
}
