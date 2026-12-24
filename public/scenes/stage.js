// Escenario de las Escenas MVP: un lienzo propio (independiente del de placas) que carga un diseño, lo reproduce y lo limpia al salir.
import { THREE, clamp01, lerp, seeded, disposeTree, cleanName, GLSL_NOISE } from './kit.js';
import { GLTFLoader } from '/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { FontLoader } from '/vendor/three/examples/jsm/loaders/FontLoader.js';
import { EffectComposer } from '/vendor/three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from '/vendor/three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '/vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { rankEmblem } from './top.js';
import { topInfo } from './topInfo.js';
import { loadTrack, syncTrack, stopTrack, trackTime } from './audio.js';
import { loadAsset, fetchAsset } from '../assets.js';

const ASSETS = '/scenes/assets/';
const FOV = 30;
export const VIEW_H = 10; // la escena se diseña en un cuadro de 10 unidades de alto (5.6 de ancho mínimo = 9:16)
const MIN_W = 5.6;
const CAM_D = VIEW_H / 2 / Math.tan((FOV * Math.PI) / 360);

// Último paso: tono, color y acabados de cámara en una sola pasada
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uExposure: { value: 1 }, uVig: { value: 0.35 }, uGrain: { value: 0.035 }, uCA: { value: 0.0012 }, uFade: { value: 0 },
    uFlash: { value: 0 }, uFlashC: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1.06 }, uCon: { value: 1.04 }, uShadow: { value: new THREE.Color(0, 0, 0) }, uAspect: { value: 1 },
    uCut: { value: 0 }, uCutA: { value: 0.5 }, uCutL: { value: 0 }, uCutC: { value: new THREE.Color(1, 1, 1) }, uRes: { value: new THREE.Vector2(1, 1) }
  },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;uniform float uTime,uExposure,uVig,uGrain,uCA,uFade,uFlash,uSat,uCon,uAspect,uCut,uCutA,uCutL;uniform vec3 uFlashC,uShadow,uCutC;uniform vec2 uRes;varying vec2 vUv;
    //@UNI
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    vec3 neutral(vec3 c){float s=.76,d=.15;float x=min(c.r,min(c.g,c.b));float o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<s)return c;float dd=1.-s;float np=1.-dd*dd/(p+dd-s);c*=np/p;float g=1.-1./(d*(p-np)+1.);return mix(c,vec3(np),g);}
    vec3 enc(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
    void main(){
      vec2 uv=vUv; vec2 q=(vUv-.5)*vec2(uAspect,1.); vec2 n=vec2(-sin(uCutA),cos(uCutA)),dr=vec2(cos(uCutA),sin(uCutA)); float sd=dot(q,n);
      if(uCut>0.){ vec2 o=(dr*.07-n*.028)*uCut*sign(sd)*min(1.,uAspect)/vec2(uAspect,1.); uv=.5+(uv-.5)*(1.-2.*max(abs(o.x),abs(o.y)))+o; }
      //@UV
      vec2 dc=uv-.5; vec2 ca=dc*dot(dc,dc)*uCA*8.;
      vec3 c; c.r=texture2D(tDiffuse,uv+ca).r; c.g=texture2D(tDiffuse,uv).g; c.b=texture2D(tDiffuse,uv-ca).b;
      if(uCut>0.&&abs(sd)<uCut*.028)c=vec3(.0);
      //@COL
      c*=uExposure; c*=1.-uVig*smoothstep(.35,.95,length(dc*vec2(min(1.,uAspect*1.1),1.))*1.35);
      c+=uFlashC*uFlash; c=enc(neutral(c));
      float g=dot(c,vec3(.299,.587,.114)); c=mix(vec3(g),c,uSat); c=(c-.5)*uCon+.5; c+=uShadow*(1.-g)*(1.-g);
      //@OUT
      if(uCutL>0.){ float along=dot(q,dr); float w=.010*uCutL*smoothstep(.95,.1,abs(along)); c=mix(c,uCutC,smoothstep(w,w*.35,abs(sd))*step(.001,w)); c+=uCutC*.35*uCutL*exp(-abs(sd)*42.)*smoothstep(1.1,.1,abs(along)); }
      c+=(h(vUv*vec2(1913.,1171.)+fract(uTime)*61.)-.5)*uGrain; c*=1.-uFade;
      gl_FragColor=vec4(c,1.);
    }`
};

function fallbackPhoto(initial) {
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const x = cv.getContext('2d');
  const g = x.createRadialGradient(S * 0.35, S * 0.28, 20, S / 2, S / 2, S * 0.75);
  g.addColorStop(0, '#ff9ac4'); g.addColorStop(0.5, '#8a3df0'); g.addColorStop(1, '#1b1140');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.fillStyle = 'rgba(255,255,255,.12)';
  x.beginPath(); x.arc(S / 2, S * 0.4, S * 0.17, 0, 7); x.fill();
  x.beginPath(); x.ellipse(S / 2, S * 0.92, S * 0.34, S * 0.3, 0, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.font = `900 ${S * 0.46}px Montserrat, system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 24;
  x.fillText(initial, S / 2, S * 0.54);
  return cv;
}

// Aclara las fotos muy oscuras: la luz de las escenas las apagaría y no se distinguiría a la persona
function liftDark(c, S) {
  try {
    const im = c.getImageData(0, 0, S, S), d = im.data, h = S / 2;
    let sum = 0, n = 0;
    for (let y = 8; y < S; y += 16) for (let x = 8; x < S; x += 16) {
      if ((x - h) ** 2 + (y - h) ** 2 > (h * 0.8) ** 2) continue;
      const i = (y * S + x) * 4; sum += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; n++;
    }
    const mean = Math.max(6, sum / n);
    if (mean > 78) return;
    const g = Math.max(0.52, Math.log(88 / 255) / Math.log(mean / 255)), lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) lut[i] = 255 * Math.pow(i / 255, g);
    for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
    c.putImageData(im, 0, 0);
  } catch { /* foto de otro sitio sin permiso de lectura: se deja igual */ }
}

const NEVER = 1e6;  // «todavía no»: un segundo al que nunca se llega (Infinity daría NaN en las cuentas)
const FADE = 0.55;  // fundido a negro del final
const LEAD = 0.45;  // lo que un momento fuerte necesita prepararse antes de su golpe
/**
 * Mientras se muestra, la escena no se apaga: su momento fuerte (def.beat = { at, every, len, from, lead, song }) vuelve cada `every` segundos.
 * Dice cuál toca en el segundo t → { at: cuándo golpea, sh: cuánto se corrió desde el primero, first: el primero, n, ts: t contado desde el primero }.
 * Si no da tiempo a verlo entero antes de la despedida, ese no sale.
 */
function turn(a, t) {
  const b = a.def.beat;
  if (!b) return { at: NEVER, first: NEVER, sh: 0, n: -1, ts: t };
  const lead = b.lead || LEAD, last = a.opts.hold ? a.opts.hold - (a.def.bye || FADE) - b.len : NEVER, ok = (i) => b.at + i * b.every <= last + 1e-6 && b.at + i * b.every - lead <= a.left;
  let n = Math.max(0, Math.floor((t + lead - b.at) / b.every));
  while (n >= 0 && !ok(n)) n--;
  if (n < 0) return { at: NEVER, first: NEVER, sh: 0, n, ts: t };
  const at = b.at + n * b.every, sh = n * b.every;
  return { at, first: b.at, sh, n, ts: t >= at ? t - sh : t };
}

export class SceneStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.active = null;
    this.fonts = {};
    this.photoCache = new Map();
    this.liftDark = true;
    this.quality = 1;
    this.token = 0;
    this.onEnd = null;
    this.soundOn = () => true;
    this.speed = 1;
    this.loop = this.loop.bind(this);
    this.onResize = this.onResize.bind(this);
  }

  ensure() {
    if (this.renderer) return;
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = r;
    this.pmrem = new THREE.PMREMGenerator(r);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 90);
    this.scene = new THREE.Scene();
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.35, 0.5, 1);
    // Un píxel inválido nunca debe apagar la pantalla entera
    const hp = this.bloom.materialHighPassFilter;
    hp.fragmentShader = hp.fragmentShader.replace(/vec4 texel = texture2D\( ?tDiffuse, vUv ?\);/, 'vec4 texel = texture2D( tDiffuse, vUv ); texel = (texel.r + texel.g + texel.b) < 9999. ? clamp(texel, 0., 64.) : vec4(0.);');
    this.finish = new ShaderPass(FinishShader);
    this.plainFinish = this.finish.material;
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.finish);
    this.gltf = new GLTFLoader();
    this.tex = new THREE.TextureLoader();
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
  }

  // ---- carga
  async font(name) {
    if (!this.fonts[name]) this.fonts[name] = loadAsset(`/fonts/${name}.typeface.json`, (u) => new FontLoader().loadAsync(u));
    return this.fonts[name];
  }
  async texture(file, { data = false, repeat = false } = {}) {
    const t = await loadAsset(ASSETS + file, (u) => this.tex.loadAsync(u));
    t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  async model(file) {
    const g = await loadAsset(ASSETS + file, (u) => this.gltf.loadAsync(u));
    g.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    g.scene.animations = g.animations; // los movimientos viajan con el modelo
    return g.scene;
  }
  async photo(person) {
    const key = person.avatarUrl || '';
    if (key && this.photoCache.has(key)) return this.photoCache.get(key);
    const first = Array.from(String(person.nickname || person.username || 'M').trim())[0] || 'M';
    let img = null;
    if (key) {
      try {
        img = await new Promise((ok, no) => {
          const i = new Image();
          i.onload = () => ok(i); i.onerror = no;
          if (!key.startsWith('data:')) i.crossOrigin = 'anonymous';
          i.src = key;
        });
      } catch { img = null; }
    }
    // Pasar por un lienzo: limita el tamaño y permite leer los píxeles (moneda y constelación)
    const S = 768, cv = document.createElement('canvas');
    const src = img || fallbackPhoto(first.toUpperCase());
    const iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height, side = Math.min(iw, ih);
    cv.width = cv.height = S;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, (iw - side) / 2, Math.max(0, (ih - side) * 0.35), side, side, 0, 0, S, S);
    if (this.liftDark && img) liftDark(c, S);
    const texture = new THREE.CanvasTexture(cv);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.userData.shared = true;
    const out = { texture, canvas: cv, aspect: 1, real: Boolean(img) };
    if (key) {
      this.photoCache.set(key, out);
      if (this.photoCache.size > 12) { const [k, v] = this.photoCache.entries().next().value; v.texture.dispose(); v.flat?.dispose(); this.photoCache.delete(k); }
    }
    return out;
  }

  // Deja listo lo que viene (fuentes, foto, archivos y música) sin tocar lo que hay en pantalla
  async preload(def, person) {
    await Promise.all([
      ...['Montserrat', ...(def.fonts || [])].map((f) => this.font(f)),
      this.photo(person),
      this.soundOn() ? loadTrack(def.id) : null,
      ...Object.values(def.assets || {}).map((f) => fetchAsset(ASSETS + (Array.isArray(f) ? f[0] : f)))
    ]);
  }

  // Reflejos: esfera pintada con el propio mundo + paneles de luz de estudio
  envFrom({ texture = null, base = 0x101018, gain = 1, lights = [] }) {
    const s = new THREE.Scene();
    const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, map: texture, color: new THREE.Color(texture ? 0xffffff : base).multiplyScalar(gain) });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), m);
    ball.rotation.y = -Math.PI / 2;
    s.add(ball);
    for (const l of lights) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(l.w || 6, l.h || 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.color ?? 0xffffff).multiplyScalar(l.gain ?? 6), side: THREE.DoubleSide }));
      p.position.set(...l.p);
      p.lookAt(0, 0, 0);
      s.add(p);
    }
    const rt = this.pmrem.fromScene(s, 0.03);
    disposeTree({ traverse: (fn) => s.traverse((o) => { if (o.material) o.material.map = null; fn(o); }) });
    this.active?.trash.push(rt);
    return rt.texture;
  }

  // Acabado propio de una escena (píxeles, trama de cómic, interferencias…): se suma al de siempre.
  // def.post = { uniforms: { uX: 0 }, uni, uv, col, out } con trozos de GLSL; devuelve sus controles
  usePost(post) {
    if (this.finish.material !== this.plainFinish) { this.finish.material.dispose(); this.finish.material = this.plainFinish; }
    if (!post) return {};
    const own = Object.fromEntries(Object.entries(post.uniforms || {}).map(([k, v]) => [k, { value: Array.isArray(v) ? new THREE.Vector3(...v) : v?.isVector2 || v?.isVector3 || v?.isVector4 ? v.clone() : v }]));
    const decl = Object.entries(own).map(([k, u]) => `uniform ${u.value?.isTexture ? 'sampler2D' : u.value?.isVector4 ? 'vec4' : u.value?.isVector3 || u.value?.isColor ? 'vec3' : u.value?.isVector2 ? 'vec2' : 'float'} ${k};`).join('');
    const frag = Object.entries({ UNI: `${GLSL_NOISE}\n${decl}\n${post.uni || ''}`, UV: post.uv, COL: post.col, OUT: post.out }).reduce((s, [k, code]) => s.replace(`//@${k}\n`, () => `${code || ''}\n`), FinishShader.fragmentShader);
    this.finish.material = new THREE.ShaderMaterial({ uniforms: { ...this.finish.uniforms, ...own }, vertexShader: FinishShader.vertexShader, fragmentShader: frag, depthTest: false, depthWrite: false });
    return own;
  }

  measure() {
    const w = Math.max(1, Math.round(window.visualViewport?.width || window.innerWidth));
    const h = Math.max(1, Math.round(window.visualViewport?.height || window.innerHeight));
    const aspect = w / h;
    const vh = Math.max(VIEW_H, MIN_W / aspect);
    return { px: w, py: h, aspect, w: vh * aspect, h: vh, safeW: Math.min(vh * aspect, 8.2), dist: (vh / VIEW_H) * CAM_D };
  }

  onResize() {
    if (!this.renderer || !this.active) return;
    const v = this.measure(), old = this.active.view;
    this.applySize(v);
    // Si se gira el aparato o cambia la forma de la pantalla, la escena se vuelve a armar a la nueva medida en el mismo segundo (salvo que ya se esté despidiendo)
    const going = this.active.left < NEVER || (this.active.end < NEVER && !this.active.opts.hold);
    if (old && !going && (Math.abs(old.safeW - v.safeW) > 0.5 || Math.abs(v.w / old.w - 1) > 0.06 || Math.abs(v.h / old.h - 1) > 0.06)) {
      clearTimeout(this.rebuildTimer);
      this.rebuildTimer = setTimeout(() => { const a = this.active; if (a) this.play(a.def, a.person, { ...a.opts, at: a.t, paused: a.paused }); }, 220);
    }
    this.active.view = Object.assign(old || {}, v);
  }

  // Puntos por píxel: 2 en el iPad; en un monitor normal se dibuja a 1.5 y se reduce, que deja los bordes más limpios
  density() { return Math.max(1.5, Math.min(window.devicePixelRatio || 1, 2)); }

  // Si el aparato no llega a ~38 cuadros/s se baja la resolución un poco (nunca los efectos). No cuentan el arranque ni
  // las pausas del navegador, y si bajarla no sirve (ahorro de batería: 30 cuadros/s fijos) se vuelve a la nitidez completa.
  pace(a, raw) {
    a.frames++;
    if (a.frames <= 40 || raw > 0.1) return;
    a.slow = a.slow ? lerp(a.slow, raw, 0.05) : 0.016;
    if (a.frames < 130 || a.slow < 0.0265 || (this.steady && a.slow < this.steady * 1.35)) return;
    if (this.quality > 0.99) this.firstSlow = a.slow;
    if (this.quality > 0.56) this.quality = Math.max(0.55, this.quality - 0.15);
    else if (a.slow > this.firstSlow * 0.9) { this.quality = 1; this.steady = a.slow; } else return;
    if (a.raised) this.wait = 12;
    a.frames = 41;
    a.slow = 0.016;
    this.applySize(this.measure());
  }

  applySize(v) {
    const pr = this.density() * this.quality;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(v.px, v.py, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(v.px, v.py);
    this.bloom.setSize(Math.round(v.px * pr * 0.5), Math.round(v.py * pr * 0.5));
    this.camera.aspect = v.aspect;
    this.camera.updateProjectionMatrix();
    this.finish.uniforms.uAspect.value = v.aspect;
    this.finish.uniforms.uRes.value.set(v.px, v.py);
    this.pxScale = (v.py * pr) / (2 * Math.tan((FOV * Math.PI) / 360));
  }

  /**
   * Reproduce un diseño. opts: { hold: segundos en pantalla (0 = se queda viva hasta que se cierre), at, paused }
   * La despedida (def.bye segundos) solo ocurre al irse: al cumplirse `hold` o cuando se llama a leave().
   */
  async play(def, person, opts = {}) {
    this.ensure();
    const token = ++this.token;
    const view = this.measure();
    const sound = this.soundOn() ? loadTrack(def.id) : null;
    const fontNames = [...new Set(['Montserrat', ...(def.fonts || [])])];
    const [fontList, photo, ...assets] = await Promise.all([
      Promise.all(fontNames.map((f) => this.font(f))),
      this.photo(person),
      ...Object.entries(def.assets || {}).map(async ([k, f]) => {
        const file = Array.isArray(f) ? f[0] : f, o = Array.isArray(f) ? f[1] : {};
        return [k, file.endsWith('.glb') ? await this.model(file) : await this.texture(file, o)];
      })
    ]);
    if (token !== this.token) {
      for (const [, a] of assets) if (a.isTexture) a.dispose(); else disposeTree(a);
      return false;
    }
    this.clear();
    const root = new THREE.Group();
    this.scene.add(root);
    const a = { def, person, opts, view, root, trash: [], plates: [], t: opts.at || 0, last: performance.now(), frames: 0, slow: 0, cue: 0, paused: Boolean(opts.paused), ended: false, end: opts.hold || NEVER, left: NEVER, cut: false };
    this.active = a;
    Object.assign(this.finish.uniforms.uFlashC.value, { r: 1, g: 1, b: 1 });
    this.finish.uniforms.uCut.value = this.finish.uniforms.uCutL.value = 0;
    const level = Math.max(1, Math.min(999, Math.round(Number(person.level) || 1)));
    const fonts = Object.fromEntries(fontNames.map((n, i) => [n, fontList[i]]));
    const ctx = {
      stage: this, scene: this.scene, root, view, photo, fonts, assets: Object.fromEntries(assets), rnd: seeded(41),
      person: { ...person, name: cleanName(person.nickname, cleanName(person.username)), level, top: topInfo(person) }, renderer: this.renderer, camera: this.camera, D: view.dist,
      /** Segundo en que empieza la despedida (NEVER mientras nadie la pide): cambia en marcha, hay que leerlo en cada cuadro */
      get out() { return a.cut || a.end >= NEVER ? NEVER : a.end - (def.bye || FADE); },
      vez: (t) => turn(a, t), fx: this.finish.uniforms, post: this.usePost(def.post), bloom: this.bloom, env: (o) => { const t = this.envFrom(o); this.scene.environment = t; return t; }
    };
    this.scene.background = new THREE.Color(def.background ?? 0x000000);
    this.scene.environmentIntensity = 1;
    Object.assign(this.bloom, { strength: 0.35, radius: 0.5, threshold: 1, ...(def.bloom || {}) });
    const look = { exposure: 1, vig: 0.35, grain: 0.03, ca: 0.0012, sat: 1.06, con: 1.04, shadow: 0x000000, ...(def.look || {}) };
    const u = this.finish.uniforms;
    u.uExposure.value = look.exposure; u.uVig.value = look.vig; u.uGrain.value = look.grain; u.uCA.value = look.ca; u.uSat.value = look.sat; u.uCon.value = look.con; u.uShadow.value.set(look.shadow);
    this.renderer.shadowMap.enabled = Boolean(def.shadows);
    Object.assign(this.camera, { fov: FOV, near: def.near ?? 0.5, far: def.far ?? 90 });
    this.applySize(view);
    a.ready = false;
    a.run = def.build(ctx);
    a.emblem = ctx.person.top && def.top ? rankEmblem(ctx, def.top) : null; // puesto en el Top 3 del LIVE
    a.timed = [];
    root.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.uniforms && (m.uniforms.uTime || m.uniforms.uPx)) a.timed.push(m.uniforms); });
    // Preparar todos los materiales antes de empezar: así no hay tirones a mitad de la animación
    try {
      this.renderer.setRenderTarget(this.composer.readBuffer);
      const warm = this.renderer.compileAsync(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
      await Promise.race([warm, new Promise((r) => setTimeout(r, 6000))]);
    } catch { this.renderer.setRenderTarget(null); }
    if (sound) await Promise.race([sound, new Promise((r) => setTimeout(r, 2500))]); // con internet lento no se espera más: el sonido entra cuando llegue
    if (token !== this.token || this.active !== a) return false;
    const start = a.t;
    for (const w of def.warm || [2.4, 4.4, 6.4, 8.5]) { a.t = w; this.frame(0); }
    a.t = start;
    this.frame(0);
    a.last = performance.now();
    a.ready = true;
    if (!this.running) { this.running = true; requestAnimationFrame(this.loop); }
    return true;
  }

  frame(dt) {
    const a = this.active, t = a.t, u = this.finish.uniforms;
    for (const m of a.timed || []) { if (m.uTime) m.uTime.value = t; if (m.uPx) m.uPx.value = this.pxScale; }
    u.uTime.value = t;
    u.uFlash.value = 0;
    const rig = { x: 0, y: 0, z: 0, lx: 0, ly: 0, roll: 0, shake: 0 };
    a.run.update(t, rig, dt);
    a.emblem?.(t);
    u.uFade.value = Math.max(1 - clamp01(t / 0.35), clamp01((t - a.end + FADE) / FADE));
    const s = rig.shake;
    const n = (k) => Math.sin(t * 61 * k) * 0.6 + Math.sin(t * 97 * k + 2) * 0.4;
    this.camera.up.set(Math.sin(rig.roll + n(0.8) * s * 0.008), Math.cos(rig.roll), 0);
    const fov = rig.fov || FOV;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.pxScale = (this.finish.uniforms.uRes.value.y * this.density() * this.quality) / (2 * Math.tan((fov * Math.PI) / 360)); }
    // Cámara libre: la escena dice dónde está (eye) y adónde mira (at), por ejemplo para volar entre árboles
    if (rig.eye) {
      this.camera.position.set(rig.eye[0] + n(1) * s * 0.16, rig.eye[1] + n(1.27) * s * 0.16, rig.eye[2]);
      if (rig.up) this.camera.up.set(rig.up[0], rig.up[1], rig.up[2]);
      this.camera.lookAt(rig.at[0], rig.at[1], rig.at[2]);
      this.composer.render();
      return;
    }
    this.camera.position.set(rig.x + n(1) * s * 0.16, rig.y + n(1.27) * s * 0.16, a.view.dist + rig.z);
    this.camera.lookAt(rig.lx + rig.x * 0.12, rig.ly + rig.y * 0.12, 0);
    // El fondo acompaña en parte a la cámara: conserva la profundidad y nunca se le ve el borde
    for (const pl of a.plates) {
      const D = a.view.dist, q = (D + rig.z - pl.userData.z) / (D + rig.z), cx = this.camera.position.x + (rig.lx + rig.x * 0.12 - this.camera.position.x) * q, cy = this.camera.position.y + (rig.ly + rig.y * 0.12 - this.camera.position.y) * q;
      pl.position.x = pl.userData.bx + cx * pl.userData.follow; pl.position.y = pl.userData.by + (pl.userData.dy || 0) + cy * pl.userData.follow;
    }
    this.composer.render();
  }

  loop() {
    const a = this.active;
    if (!a) { this.running = false; return; }
    requestAnimationFrame(this.loop);
    const now = performance.now(), raw = (now - a.last) / 1000;
    a.last = now;
    if (!a.ready || a.paused || document.hidden) return;
    // El primer cuadro puede tardar (prepara los efectos): la escena arranca en 0 para no comerse el inicio de la música
    const dt = Math.min(a.t ? 0.1 : 0.016, raw) * this.speed;
    // Si el aparato se traba, la imagen alcanza a la música; cortar la música se notaría mucho más
    const music = this.speed === 1 ? trackTime(a.def.id) : null;
    if (music === null) a.t += dt;
    else { const next = a.t + raw, gap = music - next; a.t = Math.abs(gap) > 0.08 ? music : next + gap * 0.1; }
    if (a.left >= NEVER) syncTrack(a.def.id, a.t, this.soundOn(), a.def.beat);
    this.frame(dt);
    this.pace(a, raw);
    if (a.t >= a.end && !a.ended) { a.ended = true; this.gone?.(); if (a.opts.hold) this.stop(); else a.paused = true; }
  }

  /**
   * Va a cambiar lo que hay en pantalla: la escena se despide. La promesa se cumple cuando ya se fue.
   * Si todavía estaba en plena entrada no hay nada que despedir y solo se funde.
   */
  leave() {
    const a = this.active;
    if (!a || !a.ready || a.ended) return Promise.resolve();
    if (a.left >= NEVER) {
      const b = turn(a, a.t), busy = a.def.beat?.whole && a.t > b.at - LEAD && a.t < b.at + a.def.beat.len ? b.at + a.def.beat.len - a.t : 0;
      a.cut = a.t < (a.def.beat?.from ?? 0);
      a.left = a.t;
      a.end = Math.min(a.end, a.t + (a.cut ? FADE : busy + (a.def.bye || FADE)));
      if (a.def.beat) stopTrack(a.end - a.t); // las de antes traen su final grabado en la música
      this.farewell = new Promise((r) => { this.gone = () => { this.gone = null; r(); }; });
    }
    return this.farewell;
  }

  // Ir a un segundo exacto y quedarse quieto (sirve para revisar cada momento)
  seek(t) { if (!this.active) return; stopTrack(0.1); this.active.t = t; this.active.paused = true; this.frame(0.016); }
  resume() { if (this.active) { this.active.paused = false; this.active.last = performance.now(); } }
  restart() { if (this.active) { stopTrack(0.06); Object.assign(this.active, { t: 0, ended: false, end: this.active.opts.hold || NEVER, left: NEVER, cut: false }); this.gone?.(); this.resume(); } }

  clear() {
    const a = this.active;
    if (!a) return;
    this.active = null;
    this.gone?.();
    stopTrack();
    a.run?.dispose?.();
    this.scene.remove(a.root);
    disposeTree(a.root);
    a.trash.forEach((x) => x.dispose());
    this.scene.environment = null;
    this.scene.fog = null;
  }

  // Devuelve toda la memoria gráfica (el iPad la necesita para la pantalla principal)
  release() {
    this.stop();
    if (!this.renderer) return;
    window.removeEventListener('resize', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    for (const p of this.photoCache.values()) p.texture.dispose();
    this.photoCache.clear();
    this.composer.passes.forEach((p) => p.dispose?.());
    this.composer.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer = null;
  }

  stop() {
    this.token++;
    clearTimeout(this.rebuildTimer);
    if (!this.active) return;
    this.clear();
    this.renderer.renderLists.dispose();
    this.onEnd?.();
  }
}

/** Mundo pintado con relieve real: el mapa de profundidad separa lo cercano de lo lejano al mover la cámara. */
export function worldPlate(ctx, tex, depth, { z = -13, relief = 6, fx = '', uniforms = {}, margin = 1.18, offY = 0, seg = 72, bright = 1, follow = 0.72 } = {}) {
  const u = { uTime: { value: 0 }, uMap: { value: tex }, uDepth: { value: depth }, uRelief: { value: depth ? relief : 0 }, uCam: { value: ctx.D }, uZ: { value: z }, uBright: { value: bright }, uTint: { value: new THREE.Color(1, 1, 1) }, uOff: { value: offY }, ...uniforms };
  const m = new THREE.ShaderMaterial({
    uniforms: u, depthWrite: false,
    vertexShader: `uniform sampler2D uDepth;uniform float uRelief,uCam,uZ;varying vec2 vUv;varying float vD;
      void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);float d=0.;if(uRelief>0.)d=texture2D(uDepth,uv).r;vD=d;float dz=d*uRelief;vec2 o=modelMatrix[3].xy;p.xy=o+(p.xy-o)*(uCam-uZ-dz)/(uCam-uZ);p.z+=dz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uTime,uBright;uniform vec3 uTint;varying vec2 vUv;varying float vD;
      ${Object.keys(uniforms).map((k) => `uniform ${uniforms[k].value?.isColor || uniforms[k].value?.isVector3 ? 'vec3' : uniforms[k].value?.isTexture ? 'sampler2D' : 'float'} ${k};`).join('')}
      void main(){vec2 uv=vUv;vec3 c=vec3(0.);
        ${fx.includes('SAMPLE') ? fx.replace('SAMPLE', 'c=texture2D(uMap,uv).rgb;') : `c=texture2D(uMap,uv).rgb;${fx}`}
        gl_FragColor=vec4(c*uTint*uBright,1.);}`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, depth ? seg : 1, depth ? seg : 1), m);
  const v = ctx.view, k = (v.dist - z) / v.dist, side = Math.max(v.w, v.h) * k * margin;
  mesh.scale.set(side, side, 1);
  mesh.position.set(0, offY * side, z);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  mesh.userData.u = u;
  mesh.userData.side = side;
  Object.assign(mesh.userData, { z, bx: 0, by: offY * side, follow });
  ctx.stage.active.plates.push(mesh);
  ctx.root.add(mesh);
  return mesh;
}
