// Escenario de las Placas de Estudio (mostrador de MVP): animación 2D por capas, pensada para estar horas en pantalla.
// A diferencia de las Escenas de nivel, aquí se pinta directo en colores de pantalla y con un solo acabado: gasta mucho menos.
import { THREE, clamp01, seeded, disposeTree } from '../scenes/kit.js';
import { SceneStage } from '../scenes/stage.js';
import { cleanName, setDetail } from './kit2d.js';
import { loadTrack, syncTrack, stopTrack, trackTime } from '../scenes/audio.js';
import { topInfo } from '../scenes/topInfo.js';

const DIR = '/studio/assets/';
const FOV = 30;
const NO_POST = 'vec4 post(vec2 uv){return texture2D(tMap,uv);}';

// Las fotos muy oscuras se aclaran un poco para que la persona se distinga en la placa
function bright(p) {
  const src = p.canvas;
  p.levels = new THREE.Vector2(0.05, 0.9);
  p.crop = 1;
  try {
    const s = document.createElement('canvas'); s.width = s.height = 24;
    const x = s.getContext('2d'); x.drawImage(src, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data, l = []; let m = 0;
    for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; l.push(v); m += v / 576; }
    // Fotos redondas sobre fondo negro: en las placas cuadradas se usa solo el centro
    const at = (i, j) => l[j * 24 + i];
    if ([at(0, 0), at(23, 0), at(0, 23), at(23, 23), at(2, 1), at(21, 1), at(1, 21), at(22, 22)].every((v) => v < 0.04)) p.crop = 0.7;
    l.sort((a, b) => a - b);
    const g = m > 0.3 ? 1 : Math.max(0.5, 0.55 + m * 1.5), lo = Math.pow(l[40], g), hi = Math.pow(l[545], g);
    p.levels = new THREE.Vector2(Math.min(lo, 0.5), Math.max(hi, lo + 0.18)); // para las versiones en tinta o fotocopia
    if (g === 1) return src;
    const o = document.createElement('canvas'); o.width = src.width; o.height = src.height;
    const c = o.getContext('2d'); c.drawImage(src, 0, 0);
    const im = c.getImageData(0, 0, o.width, o.height), lut = new Uint8ClampedArray(256).map((_, i) => 255 * Math.pow(i / 255, g));
    for (let i = 0; i < im.data.length; i += 4) { im.data[i] = lut[im.data[i]]; im.data[i + 1] = lut[im.data[i + 1]]; im.data[i + 2] = lut[im.data[i + 2]]; }
    c.putImageData(im, 0, 0);
    return o;
  } catch { return src; }
}

export class StudioStage extends SceneStage {
  constructor(canvas) {
    super(canvas);
    this.liftDark = false; // aquí los colores ya van directos a la pantalla
    this.act = null;    // placa en pantalla
    this.ready = null;  // siguiente placa, ya preparada
    this.onDone = null; // terminó su tiempo (el mostrador pone la siguiente)
    this.asked = 0;
    this.wait = 0;
  }

  ensure() {
    if (this.renderer) return;
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // los colores se escriben tal cual se ven
    r.autoClear = true;
    this.renderer = r;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 120);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: 0 });
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.tex = new THREE.TextureLoader();
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
  }

  // Modelos compactos (.bin): se devuelven los bytes tal cual y la placa arma su geometría
  async asset(file, opts) {
    if (!file.endsWith('.bin')) return this.texture(file, opts);
    const r = await fetch(DIR + file);
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r.arrayBuffer();
  }

  async texture(file, { repeat = false, pixel = false, mip = true } = {}) {
    const t = await this.tex.loadAsync(DIR + file);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.generateMipmaps = mip && !pixel;
    t.minFilter = pixel ? THREE.NearestFilter : mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    if (pixel) t.magFilter = THREE.NearestFilter;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  async photo(person) {
    const p = await super.photo(person);
    if (!p.flat) { p.flat = new THREE.CanvasTexture(bright(p)); p.flat.colorSpace = THREE.NoColorSpace; p.flat.anisotropy = 4; p.flat.userData.shared = true; }
    return p;
  }

  applySize(v) {
    const pr = this.density() * this.quality;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(v.px, v.py, false);
    const w = Math.round(v.px * pr), h = Math.round(v.py * pr), samples = this.act?.def.msaa ? 4 : 0;
    if (this.rt.samples !== samples) { this.rt.dispose(); this.rt.samples = samples; }
    this.rt.setSize(w, h);
    this.camera.aspect = v.aspect;
    this.camera.updateProjectionMatrix();
  }

  onResize() {
    if (!this.renderer || !this.act) return;
    const v = this.measure(), old = this.act.view;
    this.applySize(v);
    if (Math.abs(old.w - v.w) > 0.4 || Math.abs(old.h - v.h) > 0.4) {
      clearTimeout(this.rebuildTimer);
      this.rebuildTimer = setTimeout(async () => {
        const a = this.act;
        this.drop('ready');
        if (a) await this.play(a.def, a.person, { ...a.opts, at: a.t, paused: a.paused });
      }, 220);
    }
  }

  // Construye una placa completa sin mostrarla. Devuelve null si mientras tanto se pidió otra cosa.
  async load(def, person, opts = {}) {
    this.ensure();
    const view = this.measure(), sound = opts.sound !== false && this.soundOn(opts) ? loadTrack(def.id, `/studio/sound/${def.id}.mp3`) : null;
    const names = [...new Set(['Montserrat', ...(def.fonts || [])])];
    const [fontList, photo, ...assets] = await Promise.all([
      Promise.all(names.map((f) => this.font(f))),
      this.photo(person),
      ...Object.entries(def.assets || {}).map(async ([k, f]) => [k, await this.asset(...[].concat(f))])
    ]);
    const scene = new THREE.Scene(), root = new THREE.Group();
    scene.add(root);
    scene.background = new THREE.Color().setRGB(...(def.background || [0, 0, 0]));
    // En un top la placa anuncia «TOP 1» y los puntos; en el mostrador, el nivel
    const level = Math.max(1, Math.min(999, Math.round(Number(person.level) || 1))), top = topInfo(person);
    const act = { def, person, opts, view, scene, root, t: opts.at || 0, dur: Math.max(def.len, opts.dur || 0), last: 0, frames: 0, slow: 0, trash: Object.values(Object.fromEntries(assets)) };
    const ctx = {
      stage: this, scene, root, view, photo, photoTex: photo.flat, levels: photo.levels, crop: photo.crop, fonts: Object.fromEntries(names.map((n, i) => [n, fontList[i]])), assets: Object.fromEntries(assets), rnd: seeded(41), renderer: this.renderer, camera: this.camera,
      D: view.dist, act, person: { ...person, name: cleanName(person.nickname, cleanName(person.username)), handle: person.username ? `@${person.username}` : '', level, top, word: top ? 'TOP' : 'NIVEL', num: String(top ? top.rank : level) }, club: opts.club || 'CLUB DE FANS'
    };
    setDetail((view.py * this.density()) / view.h);
    act.run = def.build(ctx);
    act.timed = [];
    root.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.uniforms?.uTime) act.timed.push(m.uniforms); });
    const post = def.post || {};
    act.post = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.rt.texture }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uCover: { value: new THREE.Vector4(0, 0, 0, 0) }, uVig: { value: post.vig ?? 0.25 }, uGrain: { value: post.grain ?? 0.03 }, ...(post.uniforms?.() || {}) },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tMap;uniform float uTime,uVig,uGrain;uniform vec2 uRes;uniform vec4 uFlash,uCover;varying vec2 vUv;
        float ph(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        ${post.frag || NO_POST}
        void main(){vec4 c=post(vUv);vec2 d=(vUv-.5)*vec2(min(1.,uRes.x/uRes.y*1.2),1.);c.rgb*=1.-uVig*smoothstep(.3,.85,length(d)*1.25);
          c.rgb+=(ph(floor(vUv*uRes*.75)+floor(uTime*18.)*7.)-.5)*uGrain;c.rgb=mix(c.rgb,uFlash.rgb,uFlash.a);c.rgb=mix(c.rgb,uCover.rgb,uCover.a);gl_FragColor=vec4(c.rgb,1.);}`,
      depthTest: false, depthWrite: false
    });
    act.fx = ctx.fx = act.post.uniforms;
    act.run.fx?.(act.fx);
    // Dejar listos los materiales y las texturas: la placa entra sin tirones
    try {
      await Promise.race([this.renderer.compileAsync(scene, this.camera), new Promise((r) => setTimeout(r, 4000))]);
      scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const u of Object.values(m.uniforms || {})) if (u.value?.isTexture && u.value.image) this.renderer.initTexture(u.value); });
    } catch { /* se prepara al mostrarse */ }
    if (sound) await Promise.race([sound, new Promise((r) => setTimeout(r, 2000))]);
    return act;
  }

  // Solo baja lo que hará falta (sin armar nada), para que un puesto del top entre sin espera
  async preload(def, person, opts = {}) {
    await Promise.all([
      ...['Montserrat', ...(def.fonts || [])].map((f) => this.font(f)),
      this.photo(person),
      ...Object.values(def.assets || {}).map((f) => fetch(DIR + [].concat(f)[0]).then((r) => r.arrayBuffer())),
      this.soundOn(opts) ? loadTrack(def.id, `/studio/sound/${def.id}.mp3`) : null
    ]);
  }

  // Prepara la siguiente mientras la actual sigue en pantalla
  async prepare(def, person, opts) {
    const n = ++this.asked;
    const act = await this.load(def, person, opts);
    if (n !== this.asked) { this.free(act); return false; }
    this.drop('ready');
    this.ready = act;
    return true;
  }

  // Pone en pantalla lo que esté preparado para esa persona y diseño; si no, lo carga
  async play(def, person, opts = {}) {
    const n = ++this.asked, r = this.ready;
    let act = null;
    if (r && r.def.id === def.id && r.person === person && !opts.at) { act = r; this.ready = null; }
    else { act = await this.load(def, person, opts); if (n !== this.asked) { this.free(act); return false; } }
    act.opts = opts;
    act.dur = Math.max(def.len, opts.dur || 0);
    this.show(act);
    return true;
  }

  show(act) {
    const old = this.act;
    this.act = act;
    this.active = act; // para las funciones heredadas
    // Si la placa anterior fue fluida de principio a fin, se recupera nitidez; tras un intento fallido se espera un rato
    if (this.wait > 0) this.wait--;
    else if (old && old.frames > 200 && old.slow < 0.019 && this.quality < 1) { this.quality = Math.min(1, this.quality + 0.15); act.raised = true; }
    this.applySize(this.measure());
    act.paused = Boolean(act.opts.paused);
    this.frame(0);
    act.last = performance.now();
    if (old) this.free(old);
    if (!this.running) { this.running = true; requestAnimationFrame(this.loop); }
  }

  free(act) {
    if (!act) return;
    act.run?.dispose?.();
    disposeTree(act.root);
    act.trash.forEach((t) => t.dispose?.());
    act.post.dispose();
  }
  drop(k) { const a = this[k]; this[k] = null; if (a) this.free(a); }

  frame(dt) {
    const a = this.act;
    if (!a) return;
    const t = a.t, u = a.fx, outLen = a.def.out ?? 0.6, loop = a.opts.still ? 0 : clamp01((t - (a.dur - outLen)) / outLen);
    for (const m of a.timed) m.uTime.value = t;
    u.uTime.value = t;
    u.uRes.value.set(this.rt.width, this.rt.height);
    u.uFlash.value.w = 0;
    u.uCover.value.w = 0;
    const rig = { x: 0, y: 0, z: 0, lx: null, ly: null, roll: 0, shake: 0, zoom: 1 };
    a.run.update(t, rig, loop, dt);
    // Sacudida "a doses": cambia de posición 12 veces por segundo, como en animación dibujada
    const k = Math.floor(t * 24), n = (s) => { const q = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return (q - Math.floor(q)) * 2 - 1; }, D = this.measured?.dist || a.view.dist;
    const x = rig.x + n(1) * rig.shake * 0.14, y = rig.y + n(2) * rig.shake * 0.14;
    this.camera.position.set(x, y, D / rig.zoom + rig.z);
    this.camera.up.set(Math.sin(rig.roll + n(3) * rig.shake * 0.012), Math.cos(rig.roll), 0);
    this.camera.lookAt(rig.lx ?? x, rig.ly ?? y, 0);
    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(a.scene, this.camera);
    this.quad.material = a.post;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  measure() { return (this.measured = super.measure()); }

  loop() {
    const a = this.act;
    if (!a) { this.running = false; return; }
    requestAnimationFrame(this.loop);
    const now = performance.now(), raw = (now - a.last) / 1000;
    a.last = now;
    if (a.paused || document.hidden) return;
    const dt = Math.min(a.t ? 0.1 : 0.016, raw) * this.speed, on = a.opts.sound !== false && this.soundOn(a.opts);
    const music = this.speed === 1 && on ? trackTime(a.def.id) : null;
    if (music === null) a.t += dt;
    else { const next = a.t + raw, gap = music - next; a.t = Math.abs(gap) > 0.08 ? music : next + gap * 0.1; }
    syncTrack(a.def.id, a.t, on);
    this.frame(dt);
    this.pace(a, raw);
    if (a.t >= a.dur && !a.opts.still) {
      if (!this.onDone) this.restart();
      else if (!a.done) { a.done = true; this.onDone(a); } // la placa queda tapada por su salida hasta que entra la otra
    }
  }

  seek(t) { if (!this.act) return; stopTrack(0.1); this.act.t = t; this.act.paused = true; this.frame(0.016); }
  resume() { if (this.act) { this.act.paused = false; this.act.last = performance.now(); } }
  restart() { if (this.act) { stopTrack(0.06); this.act.t = 0; this.resume(); } }

  stop() {
    this.asked++;
    clearTimeout(this.rebuildTimer);
    stopTrack();
    this.active = null;
    this.drop('act');
    this.drop('ready');
    this.renderer?.renderLists.dispose();
  }

  release() {
    this.stop();
    if (!this.renderer) return;
    window.removeEventListener('resize', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    for (const p of this.photoCache.values()) { p.texture.dispose(); p.flat?.dispose(); }
    this.photoCache.clear();
    this.rt.dispose();
    this.quad.geometry.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer = null;
  }
}
