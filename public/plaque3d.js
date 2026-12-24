// Rutas directas (sin depender del importmap, que Safari del iPad solo entiende desde iOS 16.4)
import * as THREE from '/vendor/three/build/three.module.js';
import { RoomEnvironment } from '/vendor/three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from '/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { FontLoader } from '/vendor/three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from '/vendor/three/examples/jsm/geometries/TextGeometry.js';
import { EffectComposer } from '/vendor/three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/three/examples/jsm/postprocessing/OutputPass.js';
import { loadAsset, freeAssets } from './assets.js';

const FONT_MAP = {
  Cinzel: '/fonts/Cinzel.typeface.json',
  Orbitron: '/fonts/Orbitron.typeface.json',
  BebasNeue: '/fonts/BebasNeue.typeface.json',
  'Bebas Neue': '/fonts/BebasNeue.typeface.json',
  Montserrat: '/fonts/Montserrat.typeface.json',
  PlayfairDisplay: '/fonts/PlayfairDisplay.typeface.json',
  'Playfair Display': '/fonts/PlayfairDisplay.typeface.json',
  Syne: '/fonts/Montserrat.typeface.json'
};

// Valores calibrados de VFX, brillo holográfico y control de exposición por placa (1 al 6)
// albedoGain mantiene 100% los detalles en placas claras (celeste/plateado) igual que en Nivel 42!
const TIER_VFX_PALETTES = {
  1: { c1: '#ff3355', c2: '#b87042', c3: '#ff8a5b', metal: '#e5c9b8', holo: 0.14, bloom: 0.12, albedoGain: 1.08, emissive: 0.12, mode: 0, shards: 0 },
  2: { c1: '#14e8b4', c2: '#2596ff', c3: '#a5f3fc', metal: '#daf4ff', holo: 0.18, bloom: 0.13, albedoGain: 1.04, emissive: 0.10, mode: 1, shards: 0 },
  3: { c1: '#ffd166', c2: '#e58e12', c3: '#fff2be', metal: '#ffe082', holo: 0.20, bloom: 0.14, albedoGain: 1.06, emissive: 0.10, mode: 2, shards: 4 },
  4: { c1: '#67e8f9', c2: '#3b82f6', c3: '#e0f2fe', metal: '#cfefff', holo: 0.20, bloom: 0.15, albedoGain: 0.94, emissive: 0.06, mode: 3, shards: 6 },
  5: { c1: '#c084fc', c2: '#22d3ee', c3: '#f472b6', metal: '#f5d0fe', holo: 0.26, bloom: 0.16, albedoGain: 1.08, emissive: 0.12, mode: 4, shards: 8 },
  6: { c1: '#67e8f9', c2: '#f472b6', c3: '#ffd166', metal: '#e8f4ff', holo: 0.24, bloom: 0.16, albedoGain: 0.95, emissive: 0.06, mode: 5, shards: 10 }
};

// Paletas progresivas para Colección 2: Cápsulas Cyber-Luxury (Nv. 1 -> Nv. 50)
const CAPSULE_VFX_PALETTES = {
  1: { c1: '#ef4444', c2: '#991b1b', c3: '#fca5a5', metal: '#e5d3d3', holo: 0.18, bloom: 0.13, albedoGain: 1.06, emissive: 0.10, mode: 0, shards: 0 },
  2: { c1: '#38bdf8', c2: '#2563eb', c3: '#bae6fd', metal: '#d8f1ff', holo: 0.22, bloom: 0.14, albedoGain: 1.02, emissive: 0.10, mode: 1, shards: 0 },
  3: { c1: '#facc15', c2: '#d97706', c3: '#fef08a', metal: '#fde68a', holo: 0.24, bloom: 0.15, albedoGain: 1.05, emissive: 0.10, mode: 2, shards: 4 },
  4: { c1: '#67e8f9', c2: '#3b82f6', c3: '#e0f2fe', metal: '#dbeafe', holo: 0.26, bloom: 0.16, albedoGain: 0.96, emissive: 0.08, mode: 3, shards: 6 },
  5: { c1: '#c084fc', c2: '#22d3ee', c3: '#f472b6', metal: '#f3e8ff', holo: 0.30, bloom: 0.17, albedoGain: 1.06, emissive: 0.12, mode: 4, shards: 8 },
  6: { c1: '#38bdf8', c2: '#f472b6', c3: '#facc15', metal: '#f8fafc', holo: 0.32, bloom: 0.18, albedoGain: 0.98, emissive: 0.10, mode: 5, shards: 10 }
};

function levelToPlaqueIndex(level) {
  const n = Math.max(1, Math.min(50, Number(level) || 1));
  if (n <= 9) return 1;
  if (n <= 19) return 2;
  if (n <= 29) return 3;
  if (n <= 39) return 4;
  if (n <= 44) return 5;
  return 6;
}

export class BlenderPlaqueEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.meta = null;
    this.gltfLoader = new GLTFLoader();
    this.fontLoader = new FontLoader();
    this.texLoader = new THREE.TextureLoader();
    this.texLoader.setCrossOrigin('anonymous');
    this.assetVersion = String(Date.now());

    this.glbCache = new Map();
    this.holoTexCache = new Map();
    this.capsuleMeta = null;
    this.capsuleCache = new Map();
    this.capsuleEnergyTexCache = new Map();
    this.capsuleBackMaskTex = null;
    this.fontCache = new Map();
    this.avatarTexCache = new Map();

    this.activeCollection = 'plaques';
    this.activeCapsuleEntry = null;
    this.capsuleAssembly = { active: false, elapsed: 0, duration: 1.45 };
    this.mvpTransition = {
      active: false,
      style: 'tarot-flip',
      elapsed: 0,
      duration: 1.95,
      swapped: false,
      assemblyFired: false,
      onSwap: null
    };
    this.lastMvpTransIdx = 0;
    this.manualBackFlip = false;
    this.backFlipAngle = 0;
    this.avatarGroup = null;
    this.nameGroup = null;
    this.levelGroup = null;
    this.capsuleState = {
      tierIndex: 6,
      partAnim: true,
      animatedTex: true,
      scanner: true,
      neonColor: '',
      backHolo: 1.0,
      autoFlip: true
    };

    this.t = 0;
    this.lastNow = performance.now();
    this.speed = 1.0;
    this.pointerActive = false;
    this.pointerRx = 0;
    this.pointerRy = 0;
    this.currentRx = 0;
    this.currentRy = 0;

    this.entrance = { active: false, style: 'holo-flip', elapsed: 0, duration: 1.35 };
    this.cameraShake = 0;
    this.baseCamZ = 8.45;
    this.fullscreenPure = false;
    this.activePlaqueW = 4.4;
    this.activePlaqueH = 4.6;
    this.bloomImpulse = 0;
    this.baseBloom = 0.24;
    this.vfxIntensity = 1.0;

    this.currentPlaqueIndex = -1;
    this.currentRenderState = null;

    // Planos de rotoscopia 3D para confinar las letras dentro del nameplate exacto
    this.clipPlanes = [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), 10),
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), 10),
      new THREE.Plane(new THREE.Vector3(0, 1, 0), 10),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), 10)
    ];
    this.activeNameplateBounds = null;

    this.flareTex = this.createStarSpriteTexture();

    this.initRenderer();
    this.initLighting();
    this.initVfxBackdrop();
    this.initAtmosphericSmoke();
    this.initAmbientParticles();
    this.initBurstParticles();
    this.initStarFlares();
    this.initRaveRig();

    this.plaquePivot = new THREE.Group();
    this.scene.add(this.plaquePivot);

    this.modelContainer = new THREE.Group();
    this.plaquePivot.add(this.modelContainer);

    this.dynamicLayer = new THREE.Group();
    this.plaquePivot.add(this.dynamicLayer);

    this.orbitShardsGroup = new THREE.Group();
    this.plaquePivot.add(this.orbitShardsGroup);
    this.orbitShards = [];

    // Contenedor dedicado para el Podio Real 3D de 4 piezas (Pillar_1 Oro, Pillar_2 Plata, Pillar_3 Bronce, Crown_Top)
    this.podiumGroup = new THREE.Group();
    this.podiumGroup.visible = false;
    this.plaquePivot.add(this.podiumGroup);
    this.podiumMode = false;
    this.podiumMeta = null;
    this.podiumEntry = null;
    this.podiumDynamicNodes = [];
    this.podiumAnim = {
      active: false,
      elapsed: 0,
      fired3: false,
      fired2: false,
      fired1: false,
      firedCrown: false,
      onRankReveal: null
    };

    this.holoUniforms = {
      uTime: { value: 0 },
      uStrength: { value: 0.45 },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uMask: { value: null },
      uColor1: { value: new THREE.Color('#67e8f9') },
      uColor2: { value: new THREE.Color('#f472b6') },
      uColor3: { value: new THREE.Color('#ffd166') },
      uRainbow: { value: 1.0 }
    };

    // Uniforms compartidos para el reflejo holográfico animado en las letras 3D (Nombre y Nivel)
    this.textHoloUniforms = {
      uTime: { value: 0 },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uColor1: { value: new THREE.Color('#67e8f9') },
      uColor2: { value: new THREE.Color('#f472b6') },
      uColor3: { value: new THREE.Color('#ffd166') },
      uHoloAmount: { value: 0.42 },
      uRainbow: { value: 1.0 }
    };

    this.bindPointer();
    this.resize();
    const handleViewportChange = () => {
      this.resize();
      // iPad/Safari anima el giro de pantalla ~250ms; recalibrar tras el giro!
      setTimeout(() => this.resize(), 140);
      setTimeout(() => this.resize(), 380);
    };
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('orientationchange', handleViewportChange);
    if (screen.orientation && screen.orientation.addEventListener) {
      screen.orientation.addEventListener('change', handleViewportChange);
    }
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
    }
    this.animate();
  }

  createStarSpriteTexture() {
    // Partícula suave en forma de chispa cristalina / bokeh (sin cruz artificial)
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 58);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(215,240,255,0.72)');
    g.addColorStop(0.55, 'rgba(120,210,255,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#04060d');

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 100);
    this.camera.position.set(0, 0, 9.45);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(this.createStudioEnvironment(), 0.04).texture;
    pmrem.dispose();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(window.innerWidth * dpr)),
      Math.max(1, Math.floor(window.innerHeight * dpr)),
      { type: THREE.HalfFloatType, samples: 4 }
    );
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Threshold estricto (1.45): SOLO chispas/cristales/neón hacen bloom; NINGUNA placa celeste o plateada ni el avatar se quema!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.13,
      0.24,
      1.45
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  createStudioEnvironment() {
    // Estudio luminoso de joyería SIN foco blanco quemado en el techo:
    // da brillo vivo al oro 24K, alas, cristales y reverso grabado sin reflejar blanco sobre el nameplate al mirar arriba!
    const env = new THREE.Scene();
    env.background = new THREE.Color('#2c364d');

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const addPanel = (colorHex, intensity, pos, scale) => {
      const col = new THREE.Color(colorHex).multiplyScalar(intensity);
      const mesh = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: col }));
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.scale.set(scale[0], scale[1], scale[2]);
      env.add(mesh);
    };

    // Softboxes frontales-laterales amplios (iluminan de lleno las alas, corona y metales)
    addPanel('#fff3d4', 2.4, [-9.5, 0.8, 6.5], [1.2, 9.5, 7.5]);
    addPanel('#dcf4ff', 2.4, [9.5, -0.4, 6.5], [1.2, 9.5, 7.5]);
    // Softboxes laterales puros para realce 3D de bordes y biseles
    addPanel('#ffffff', 1.8, [-11.5, 0.0, 0.0], [0.5, 10.0, 8.0]);
    addPanel('#ffffff', 1.8, [11.5, 0.0, 0.0], [0.5, 10.0, 8.0]);
    // Paneles traseros amplios para que el reverso forjado en acero y oro brille al girar 180°/360°
    addPanel('#f8fafc', 2.2, [-6.0, 1.5, -9.0], [7.5, 7.5, 0.5]);
    addPanel('#fde68a', 2.0, [6.0, -1.0, -9.0], [7.5, 7.5, 0.5]);
    // Relleno inferior equilibrado + techo oscuro suave (nunca panel blanco 100 arriba!)
    addPanel('#cbd5e1', 0.85, [0, -9.5, 4.0], [12.0, 0.5, 8.0]);
    addPanel('#171e2e', 1.0, [0, 10.0, 2.0], [16.0, 0.5, 14.0]);

    return env;
  }

  initLighting() {
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.90);
    this.scene.add(this.ambientLight);
    this.hemiLight = new THREE.HemisphereLight(0xf0f6ff, 0x3b4863, 0.48);
    this.scene.add(this.hemiLight);

    // Luz clave frontal-derecha (altura neutral y=0.4 -> da gran brillo y relieve sin quemar al inclinar hacia arriba!)
    this.keyLight = new THREE.DirectionalLight(0xfffaf0, 0.85);
    this.keyLight.position.set(3.8, 0.4, 6.4);
    this.scene.add(this.keyLight);

    // Luz de relleno frontal-izquierda para que ambos lados de las alas y corona brillen parejos
    this.fillLight = new THREE.DirectionalLight(0xeef6ff, 0.54);
    this.fillLight.position.set(-4.4, -0.4, 5.6);
    this.scene.add(this.fillLight);

    // Luz trasera dedicada para iluminar el reverso grabado coleccionable cuando gira 180°/360°
    this.backLight = new THREE.DirectionalLight(0xf1f5f9, 0.90);
    this.backLight.position.set(-3.0, 1.8, -6.5);
    this.scene.add(this.backLight);

    this.rimLeft = new THREE.PointLight(0x67e8f9, 2.5, 16);
    this.rimLeft.position.set(-6.2, 1.4, 0.8);
    this.scene.add(this.rimLeft);

    this.rimRight = new THREE.PointLight(0xf472b6, 2.5, 16);
    this.rimRight.position.set(6.2, -1.2, 0.8);
    this.scene.add(this.rimRight);

    this.sweepLight = new THREE.PointLight(0xffffff, 0.42, 12);
    this.sweepLight.position.set(0, -0.2, 4.6);
    this.scene.add(this.sweepLight);

    // Luz sutil para los biseles de las letras 3D (colocada abajo para realzar relieve sin reflejo blanco superior)
    this.textKeyLight = new THREE.PointLight(0xffffff, 0.55, 5.5);
    this.textKeyLight.position.set(0.4, -1.8, 2.6);
    this.scene.add(this.textKeyLight);
  }

  initVfxBackdrop() {
    this.auraUniforms = {
      uTime: { value: 0 },
      uMode: { value: 5 },
      uIntensity: { value: 1.0 },
      uBurst: { value: 0.0 },
      uColor1: { value: new THREE.Color('#67e8f9') },
      uColor2: { value: new THREE.Color('#f472b6') },
      uColor3: { value: new THREE.Color('#ffd166') }
    };

    const auraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.auraUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uMode;
        uniform float uIntensity;
        uniform float uBurst;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        uniform vec3 uColor3;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          // Coordenadas circulares continuas (0 costuras en atan2!)
          vec2 dir = p / max(r, 0.0001);

          float radial = exp(-r * r * 2.8);
          vec3 col = mix(uColor1, uColor2, 0.5 + 0.5 * sin(a * 2.0 + uTime * 0.65)) * radial * 0.32;

          // Tier 2+: Anillo energético limpio
          if (uMode >= 1.0) {
            float ring1 = smoothstep(0.032, 0.0, abs(r - (0.56 + 0.02 * sin(uTime * 1.5))));
            float ringPulse = 0.55 + 0.45 * sin(a * 6.0 - uTime * 2.0);
            col += uColor1 * ring1 * ringPulse * 0.24;
          }

          // Tier 3+: Rayos volumétricos (God-Rays) suaves detrás de la placa
          if (uMode >= 2.0) {
            float rays = pow(max(0.0, 0.5 + 0.5 * sin(a * 12.0 + uTime * 0.45)), 4.0);
            float rays2 = pow(max(0.0, 0.5 + 0.5 * sin(a * 8.0 - uTime * 0.35)), 3.0);
            float rayMask = smoothstep(1.02, 0.22, r) * smoothstep(0.14, 0.38, r);
            col += mix(uColor3, uColor1, 0.4) * (rays * 0.45 + rays2 * 0.35) * rayMask * 0.26;
          }

          // Tier 4+: Corona cristalina continua sin costuras
          if (uMode >= 3.0) {
            float arcN = noise(dir * 3.4 + vec2(uTime * 0.7, -uTime * 0.5));
            float corona = smoothstep(0.055, 0.0, abs(r - (0.64 + (arcN - 0.5) * 0.09)));
            col += uColor1 * corona * 0.28;
          }

          // Tier 5+: Vórtice de nebulosa cósmica continuo (sin costuras)
          if (uMode >= 4.0) {
            float swirl = 2.6 * exp(-r * 1.4) - uTime * 0.48;
            float cs = cos(swirl); float sn = sin(swirl);
            vec2 sp = mat2(cs, -sn, sn, cs) * p;
            float neb = noise(sp * 3.4 + uTime * 0.22);
            float neb2 = noise(sp * 5.6 - uTime * 0.28);
            float nebMask = smoothstep(0.98, 0.24, r);
            col += mix(uColor2, uColor1, neb2) * neb * nebMask * 0.34;
          }

          // Tier 6 (Nv 45-50): Corona Prisma Arcoíris balanceada (lujosa, sin blanquear!)
          if (uMode >= 5.0) {
            float prismAngle = a * 2.0 + r * 3.0 - uTime * 0.9;
            vec3 rainbow = 0.5 + 0.5 * cos(prismAngle + vec3(0.0, 2.094, 4.188));
            float haloRing = smoothstep(0.04, 0.0, abs(r - 0.67));
            float holoRays = pow(max(0.0, 0.5 + 0.5 * sin(a * 16.0 - uTime * 0.75)), 5.0) * smoothstep(1.02, 0.24, r);
            col += rainbow * (haloRing * 0.38 + holoRays * 0.34 + radial * 0.16);
          }

          // Onda expansiva limpia al subir de nivel
          if (uBurst > 0.01) {
            float waveR = (1.0 - uBurst) * 1.15;
            float wave = smoothstep(0.055, 0.0, abs(r - waveR)) * uBurst;
            col += mix(uColor1, vec3(1.0), 0.45) * wave * 0.75;
          }

          float vignette = smoothstep(1.05, 0.40, r);
          // Atenuar levemente el núcleo central detrás de la placa para dar contraste oscuro a las alas/corona
          float centerPocket = mix(0.38, 1.0, smoothstep(0.18, 0.56, r));
          vec3 finalCol = min(col * vignette * centerPocket * uIntensity, vec3(0.72));
          float alpha = clamp(length(finalCol), 0.0, 0.88);
          gl_FragColor = vec4(finalCol, alpha);
        }
      `
    });

    this.auraMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 11.2), auraMat);
    this.auraMesh.position.set(0, 0, -1.4);
    this.scene.add(this.auraMesh);
  }

  initAtmosphericSmoke() {
    // Humo volumétrico cinematográfico direccional (nace del centro-costado y cruza suavemente detrás y delante de la placa!)
    // Soporta color personalizado en vivo o cambio cromático automático por tier.
    this.smokeUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uBurst: { value: 0.0 },
      uColor1: { value: new THREE.Color('#67e8f9') },
      uColor2: { value: new THREE.Color('#f472b6') },
      uColor3: { value: new THREE.Color('#ffd166') },
      uCustomColor: { value: new THREE.Color('#38bdf8') },
      uUseCustom: { value: 0.0 }
    };

    const makeSmokeMat = (isFront) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: isFront ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: {
          ...this.smokeUniforms,
          uLayer: { value: isFront ? 1.0 : 0.0 }
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform float uTime;
          uniform float uIntensity;
          uniform float uBurst;
          uniform float uLayer;
          uniform vec3 uColor1;
          uniform vec3 uColor2;
          uniform vec3 uColor3;
          uniform vec3 uCustomColor;
          uniform float uUseCustom;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash(i);
            float b = hash(i + vec2(1.0, 0.0));
            float c = hash(i + vec2(0.0, 1.0));
            float d = hash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.52;
            mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
            for (int i = 0; i < 5; i++) {
              v += a * noise(p);
              p = rot * p * 2.04 + vec2(17.3, 9.2);
              a *= 0.50;
            }
            return v;
          }

          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.15) discard;

            float t = uTime * (uLayer > 0.5 ? 0.36 : 0.28);

            // Corriente diagonal cinematográfica: nace desde el centro-izquierda y fluye en remolinos cruzando la placa!
            vec2 dirFlow = vec2(-t * 0.95, -t * 0.62);
            vec2 baseCoord = p * (uLayer > 0.5 ? 2.15 : 1.75) + dirFlow;

            // Doble domain-warping fluido para volutas sedosas y filamentos de humo real
            vec2 q = vec2(
              fbm(baseCoord + vec2(1.7, 9.2) + uLayer * 4.3),
              fbm(baseCoord + vec2(8.3, 2.8) + vec2(-t * 0.42, t * 0.30))
            );
            vec2 rWarp = vec2(
              fbm(baseCoord + 2.65 * q + vec2(t * 0.35, -t * 0.45)),
              fbm(baseCoord - 2.10 * q + vec2(-t * 0.25, t * 0.40))
            );
            float plume = fbm(baseCoord + 2.4 * rWarp);
            float wisps = smoothstep(0.30, 0.80, plume);
            float filaments = pow(smoothstep(0.46, 0.90, rWarp.x * 0.6 + rWarp.y * 0.4), 1.85);

            // Forma del chorro de humo: nace en el centro-izquierda y se expande hacia el centro y la derecha-arriba
            vec2 src = p - vec2(-0.28, -0.18);
            float jetAxis = abs(src.y * 0.78 - src.x * 0.48 + (q.x - 0.5) * 0.55);
            float jetEnv = smoothstep(1.18, 0.10, jetAxis) * smoothstep(-1.15, -0.35, p.x);
            float coreBloom = exp(-dot(p - vec2(-0.08, -0.10), p - vec2(-0.08, -0.10)) * 1.45);
            float edgeFade = smoothstep(1.12, 0.30, r);

            // En la capa frontal el humo SÍ cruza por delante de las alas y cuerpo, pero se aclara suavemente justo sobre el nombre
            float nameBox = smoothstep(0.14, 0.32, max(abs(p.x) * 0.72, abs(p.y + 0.36) * 1.65));
            float frontReadability = uLayer > 0.5 ? mix(0.32, 1.0, nameBox) : 1.0;

            float density = (wisps * 0.72 + filaments * 0.58) * (0.48 * jetEnv + 0.52 * coreBloom) * edgeFade * frontReadability;
            density = pow(max(0.0, density), 1.08);

            float strength = clamp(uIntensity, 0.25, 1.6);
            float baseGain = uLayer > 0.5 ? 0.36 : 0.62;
            float alpha = clamp(density * (baseGain + uBurst * 0.28) * strength, 0.0, uLayer > 0.5 ? 0.30 : 0.56);

            // Color animado cinematográfico: cambia suavemente por nivel o usa el color elegido en Studio!
            float colorWave = 0.5 + 0.5 * sin(p.x * 1.6 - p.y * 1.1 + q.x * 3.2 - uTime * 0.55);
            vec3 autoCol = mix(uColor1, uColor2, colorWave);
            autoCol = mix(autoCol, uColor3, filaments * 0.45);

            vec3 customDeep = uCustomColor * 0.58;
            vec3 customHi = mix(uCustomColor, vec3(0.95, 0.98, 1.0), 0.32);
            vec3 customCol = mix(customDeep, customHi, smoothstep(0.25, 0.85, wisps + filaments * 0.5));

            vec3 smokeRgb = mix(autoCol, customCol, uUseCustom);
            // Volumen de luz/sombra en las volutas de humo
            smokeRgb *= (0.58 + 0.58 * wisps + 0.28 * filaments);

            // Con AdditiveBlending en capa frontal multiplicamos por alpha suave para volutas limpias sin quemar
            vec3 outCol = uLayer > 0.5 ? smokeRgb * alpha * 0.78 : smokeRgb;
            gl_FragColor = vec4(min(outCol, vec3(0.75)), alpha);
          }
        `
      });

    this.smokeBackMesh = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 9.8), makeSmokeMat(false));
    this.smokeBackMesh.position.set(0, -0.05, -0.58);
    this.smokeBackMesh.renderOrder = 0;
    this.scene.add(this.smokeBackMesh);

    this.smokeFrontMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 8.6), makeSmokeMat(true));
    this.smokeFrontMesh.position.set(0, -0.08, 0.56);
    this.smokeFrontMesh.renderOrder = 6;
    this.scene.add(this.smokeFrontMesh);
  }

  initAmbientParticles() {
    const count = 190;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 10.5;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 7.8;
      positions[i * 3 + 2] = (Math.random() - 0.48) * 4.2;
      seeds[i * 3] = Math.random() * 6.28;
      seeds[i * 3 + 1] = 0.35 + Math.random() * 1.1;
      seeds[i * 3 + 2] = Math.random();
      sizes[i] = 5 + Math.random() * 14;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.ambientUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uMode: { value: 5 },
      uColor1: { value: new THREE.Color('#67e8f9') },
      uColor2: { value: new THREE.Color('#f472b6') },
      uColor3: { value: new THREE.Color('#ffd166') }
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.ambientUniforms,
      vertexShader: `
        attribute vec3 aSeed;
        attribute float aSize;
        varying float vAlpha;
        varying float vTint;
        uniform float uTime;
        uniform float uMode;

        void main() {
          vec3 pos = position;
          float spd = aSeed.y * (0.32 + uMode * 0.06);
          pos.y = mod(pos.y + uTime * spd + 3.9, 7.8) - 3.9;
          pos.x += sin(uTime * 0.85 + aSeed.x) * (0.20 + uMode * 0.06);
          if (uMode >= 4.0) {
            float ang = uTime * 0.22 * aSeed.y;
            float c = cos(ang); float s = sin(ang);
            pos.xy = mat2(c, -s, s, c) * pos.xy * 0.94;
          }
          vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 2.5 + aSeed.x * 3.0));
          vTint = aSeed.z;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (6.0 / max(1.5, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        varying float vTint;
        uniform float uIntensity;
        uniform float uMode;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        uniform vec3 uColor3;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          float star = exp(-abs(uv.x) * 14.0) * exp(-abs(uv.y) * 3.4) +
                       exp(-abs(uv.y) * 14.0) * exp(-abs(uv.x) * 3.4);
          float core = exp(-d * d * 26.0);
          float shape = clamp(core * 0.85 + star * 0.5, 0.0, 1.0) * smoothstep(0.5, 0.14, d);

          vec3 col = vTint < 0.33 ? uColor1 : (vTint < 0.66 ? uColor2 : uColor3);
          if (uMode >= 5.0) col = mix(col, vec3(1.0), 0.25);
          gl_FragColor = vec4(col, shape * vAlpha * 0.72 * uIntensity);
        }
      `
    });

    this.ambientPoints = new THREE.Points(geo, mat);
    this.scene.add(this.ambientPoints);
  }

  initBurstParticles() {
    this.burstCount = 240;
    this.burstPositions = new Float32Array(this.burstCount * 3);
    this.burstVelocities = new Float32Array(this.burstCount * 3);
    this.burstColors = new Float32Array(this.burstCount * 3);
    this.burstLife = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.burstPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.burstColors, 3));

    // Usa sprite de estrella suave (0 cuadrados!)
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      map: this.flareTex,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.burstPoints = new THREE.Points(geo, mat);
    this.scene.add(this.burstPoints);
  }

  initStarFlares() {
    // Destello óptico cinematográfico (lente anamórfica + dispersión cromática + 6 rayos de diafragma finos)
    // Reemplaza por completo la cruz simple por un brillo óptico orgánico de joyería!
    const createOpticalFlare = (seedOffset) => {
      const uniforms = {
        uTime: { value: 0 },
        uIntensity: { value: 0.0 },
        uSeed: { value: seedOffset },
        uColor1: { value: new THREE.Color('#67e8f9') },
        uColor2: { value: new THREE.Color('#ffd166') }
      };
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform float uTime;
          uniform float uIntensity;
          uniform float uSeed;
          uniform vec3 uColor1;
          uniform vec3 uColor2;

          void main() {
            if (uIntensity < 0.01) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;
            float a = atan(p.y, p.x);

            // Núcleo micro-diamante ultra nítido
            float core = exp(-r * r * 110.0);
            // Halo óptico suave con tinte cromático
            float halo = exp(-r * r * 11.0) * 0.34;
            // Sutil anillo bokeh de lente
            float lensRing = smoothstep(0.06, 0.0, abs(r - 0.42)) * 0.14;

            // 6 rayos de apertura óptica rotando muy suavemente (NO cruz + simple!)
            float rot = uTime * 0.25 + uSeed;
            float blades = pow(max(0.0, cos((a + rot) * 3.0)), 22.0) * exp(-r * 4.4);
            float subBlades = pow(max(0.0, cos((a - rot * 0.6 + 0.52) * 3.0)), 32.0) * exp(-r * 6.2) * 0.65;

            // Destello horizontal anamórfico de cine (fino y elegante)
            float anamorphic = exp(-abs(p.y) * 42.0) * exp(-abs(p.x) * 3.6) * 0.72;

            // Dispersión cromática real (puntas cian/dorado + centro cristalino)
            vec3 rayCol = mix(uColor2, uColor1, clamp(r * 1.4, 0.0, 1.0));
            vec3 col = vec3(1.0) * core * 1.15
                     + rayCol * (blades * 0.85 + subBlades * 0.55 + lensRing)
                     + mix(uColor1, vec3(1.0), 0.45) * anamorphic
                     + mix(uColor2, uColor1, 0.5) * halo;

            float fade = smoothstep(1.0, 0.22, r);
            float alpha = clamp(length(col) * fade * uIntensity, 0.0, 1.0);
            gl_FragColor = vec4(col * fade * uIntensity, alpha);
          }
        `
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), mat);
      mesh.renderOrder = 10;
      mesh.userData.uniforms = uniforms;
      return mesh;
    };

    this.flareTL = createOpticalFlare(0.35);
    this.flareTR = createOpticalFlare(1.9);
    this.flareBR = createOpticalFlare(3.1);
    this.scene.add(this.flareTL, this.flareTR, this.flareBR);
  }

  // =========================================================================
  // MODO TECNO / RAVE 3D: LÁSERES DMX VOLUMÉTRICOS, LUCES STROBE Y REACTIVO AL BEAT!
  // =========================================================================
  initRaveRig() {
    this.technoMode = false;
    this.raveEnergy = { bass: 0, mid: 0, high: 0, beat: 0, snare: 0, beatCount: 0, hard: 0, crazy: 0 };
    this.raveBurstCooldown = 0;
    this.raveDanceDir = 1;
    this.raveJumpVel = 0;
    this.raveJumpY = 0;
    this.raveMoveIndex = 0;
    this.raveTrick = { active: false, type: 'whip', dir: 1, elapsed: 0, duration: 0.55 };
    this.lastRaveBeatCount = -1;

    this.raveGroup = new THREE.Group();
    this.raveGroup.visible = false;
    this.scene.add(this.raveGroup);

    // 3 luces dinámicas de club que bañan la placa/cápsula 3D en neón sincronizado al beat
    this.raveLightL = new THREE.PointLight('#00f5ff', 0, 18, 1.4);
    this.raveLightL.position.set(-4.6, 2.8, 3.8);
    this.raveLightR = new THREE.PointLight('#ff0099', 0, 18, 1.4);
    this.raveLightR.position.set(4.6, -2.2, 3.8);
    this.raveStrobeLight = new THREE.PointLight('#ffffff', 0, 22, 1.2);
    this.raveStrobeLight.position.set(0, 3.2, 5.2);
    this.raveGroup.add(this.raveLightL, this.raveLightR, this.raveStrobeLight);

    // 6 haces láser volumétricos DMX que barren desde las esquinas superiores e inferiores
    this.raveLaserBeams = [];
    const laserMatVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const laserMatFrag = `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float dx = abs(vUv.x - 0.5) * 2.0;
        float core = exp(-dx * dx * 18.0);
        float glow = exp(-dx * dx * 3.4);
        float lenFade = smoothstep(0.0, 0.08, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.35);
        float shimmer = 0.85 + 0.15 * sin(vUv.y * 28.0 - uTime * 16.0);
        vec3 col = mix(uColor, vec3(1.0), core * 0.72);
        float alpha = (glow * 0.58 + core * 0.65) * lenFade * shimmer * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `;

    const beamConfigs = [
      { x: -5.2, y: 4.1, z: -2.2, baseAngle: -0.55, speed: 2.3, amp: 0.58, color: '#00f5ff', phase: 0.0 },
      { x: 5.2,  y: 4.1, z: -2.2, baseAngle:  0.55, speed: 2.3, amp: 0.58, color: '#ff0099', phase: Math.PI },
      { x: -3.2, y: 4.4, z: -2.6, baseAngle: -0.25, speed: 3.1, amp: 0.72, color: '#39ff14', phase: 1.2 },
      { x: 3.2,  y: 4.4, z: -2.6, baseAngle:  0.25, speed: 3.1, amp: 0.72, color: '#a855f7', phase: 4.3 },
      { x: -5.4, y: -3.8, z: -2.4, baseAngle: -2.55, speed: 1.9, amp: 0.45, color: '#ff0099', phase: 2.1 },
      { x: 5.4,  y: -3.8, z: -2.4, baseAngle:  2.55, speed: 1.9, amp: 0.45, color: '#00f5ff', phase: 5.2 }
    ];

    const beamGeo = new THREE.PlaneGeometry(1.45, 14.0);
    beamGeo.translate(0, -7.0, 0);

    for (const cfg of beamConfigs) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(cfg.color) },
          uOpacity: { value: 0.65 },
          uTime: { value: 0 }
        },
        vertexShader: laserMatVert,
        fragmentShader: laserMatFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.position.set(cfg.x, cfg.y, cfg.z);
      mesh.userData = cfg;
      this.raveGroup.add(mesh);
      this.raveLaserBeams.push(mesh);
    }

    // Anillo ecualizador + shockwave rave detrás de la placa
    this.raveRingUniforms = {
      uTime: { value: 0 },
      uBass: { value: 0 },
      uBeat: { value: 0 },
      uColorA: { value: new THREE.Color('#00f5ff') },
      uColorB: { value: new THREE.Color('#ff0099') }
    };
    const ringMat = new THREE.ShaderMaterial({
      uniforms: this.raveRingUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBass;
        uniform float uBeat;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float ang = atan(p.y, p.x);
          float ring1 = exp(-pow((r - (0.42 + uBass * 0.14)) * 16.0, 2.0));
          float ring2 = exp(-pow((r - (0.58 + uBeat * 0.24)) * 12.0, 2.0));
          float eq = 0.5 + 0.5 * sin(ang * 24.0 + uTime * 8.0);
          float eqRing = exp(-pow((r - (0.46 + eq * uBass * 0.16)) * 18.0, 2.0)) * (0.4 + 0.6 * uBass);
          float flash = exp(-r * r * 2.4) * uBeat * 0.34;
          vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(ang * 3.0 - uTime * 4.5));
          float alpha = clamp((ring1 * 0.55 + ring2 * 0.45 * uBeat + eqRing * 0.42 + flash), 0.0, 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.raveRingMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5), ringMat);
    this.raveRingMesh.position.set(0, 0, -1.75);
    this.raveGroup.add(this.raveRingMesh);
  }

  setTechnoMode(active) {
    this.technoMode = Boolean(active);
    if (this.raveGroup) {
      this.raveGroup.visible = this.technoMode;
    }
    if (!this.technoMode) {
      this.scene.background.set('#04060d');
      if (this.raveLightL) this.raveLightL.intensity = 0;
      if (this.raveLightR) this.raveLightR.intensity = 0;
      if (this.raveStrobeLight) this.raveStrobeLight.intensity = 0;
      if (this.ambientLight) this.ambientLight.intensity = 0.90;
      if (this.hemiLight) this.hemiLight.intensity = 0.48;
      if (this.keyLight) this.keyLight.intensity = 0.85;
      if (this.fillLight) this.fillLight.intensity = 0.54;
      this.raveJumpY = 0;
      this.raveJumpVel = 0;
      this.raveMoveIndex = 0;
      this.raveTrick.active = false;
      // Restaurar intensidad normal del fondo y humo
      if (this.currentRenderState?.config) {
        const cfg = this.currentRenderState.config;
        this.auraUniforms.uIntensity.value = cfg.showParticles ? this.vfxIntensity : 0.25;
        this.smokeUniforms.uIntensity.value = cfg.showSmoke !== false ? this.vfxIntensity : 0.0;
      }
      this.updateCameraFit();
    } else {
      // Oscurecer el salón/fondo como una RAVE REAL para que los láseres DMX y el halo neón brillen brutal!
      this.scene.background.set('#010104');
      if (this.ambientLight) this.ambientLight.intensity = 0.48;
      if (this.hemiLight) this.hemiLight.intensity = 0.20;
      if (this.keyLight) this.keyLight.intensity = 0.62;
      if (this.fillLight) this.fillLight.intensity = 0.34;
      this.auraUniforms.uIntensity.value = 0.16;
      this.smokeUniforms.uIntensity.value = 0.32;
      this.updateCameraFit();
      this.triggerRaveDropBurst();
    }
  }

  setRaveEnergy(energy) {
    if (energy) this.raveEnergy = energy;
  }

  triggerRaveDropBurst() {
    this.bloomImpulse = 0.18;
    this.cameraShake = Math.max(this.cameraShake, 0.12);
    this.auraUniforms.uBurst.value = 0.85;
    const raveColors = [
      new THREE.Color('#00f5ff'),
      new THREE.Color('#ff0099'),
      new THREE.Color('#39ff14'),
      new THREE.Color('#c084fc')
    ];
    for (let i = 0; i < this.burstCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 4.2;
      this.burstPositions[i * 3] = (Math.random() - 0.5) * 1.4;
      this.burstPositions[i * 3 + 1] = (Math.random() - 0.5) * 1.8;
      this.burstPositions[i * 3 + 2] = 0.35;
      this.burstVelocities[i * 3] = Math.cos(ang) * spd;
      this.burstVelocities[i * 3 + 1] = Math.sin(ang) * spd + 0.7;
      this.burstVelocities[i * 3 + 2] = (Math.random() - 0.3) * 2.4;
      const col = raveColors[i % raveColors.length];
      this.burstColors[i * 3] = col.r;
      this.burstColors[i * 3 + 1] = col.g;
      this.burstColors[i * 3 + 2] = col.b;
    }
    this.burstPoints.geometry.attributes.position.needsUpdate = true;
    this.burstPoints.geometry.attributes.color.needsUpdate = true;
    this.burstLife = 1.0;
  }

  triggerLevelUpVfx(level, style = 'holo-flip', accentOverride = '', favoritePool = []) {
    // Una subida de nivel SIEMPRE interrumpe cualquier transición de carrusel MVP!
    this.mvpTransition.active = false;
    this.mvpTransition.onSwap = null;

    const pIdx = levelToPlaqueIndex(level);
    const pal = (this.activeCollection === 'capsules' ? CAPSULE_VFX_PALETTES[pIdx] : TIER_VFX_PALETTES[pIdx]) || TIER_VFX_PALETTES[6];
    const cList = [
      new THREE.Color(accentOverride || pal.c1),
      new THREE.Color(pal.c2),
      new THREE.Color(pal.c3),
      new THREE.Color('#ffffff')
    ];

    const pool = this.activeCollection === 'capsules'
      ? [
          'capsule-tarot-reveal',
          'capsule-assembly',
          'capsule-vault-flip',
          'capsule-wing-bloom',
          'capsule-prism-orbit',
          'capsule-lunar-eclipse',
          'capsule-card-deal',
          'capsule-laser-scan'
        ]
      : [
          'holo-flip',
          'double-coin-spin',
          'eclipse-reveal',
          'meteor-slam',
          'royal-ascend',
          'vortex-summon',
          'tumble-flip',
          'dimensional-warp',
          'pendulum-hero',
          'divine-drop'
        ];
    let chosenStyle = style;
    if (style === 'favorites-random') {
      const validFavs = Array.isArray(favoritePool) ? favoritePool.filter((x) => x && x !== 'random' && x !== 'favorites-random') : [];
      const src = validFavs.length > 0 ? validFavs : pool;
      chosenStyle = src[Math.floor(Math.random() * src.length)];
    } else if (style === 'random') {
      chosenStyle = pool[Math.floor(Math.random() * pool.length)];
    }
    const durMap = {
      'capsule-tarot-reveal': 2.25,
      'capsule-assembly': 1.50,
      'capsule-vault-flip': 2.40,
      'capsule-wing-bloom': 1.95,
      'capsule-prism-orbit': 2.25,
      'capsule-lunar-eclipse': 2.35,
      'capsule-card-deal': 2.15,
      'capsule-laser-scan': 1.95,
      'double-coin-spin': 1.55,
      'eclipse-reveal': 1.65,
      'pendulum-hero': 1.55,
      'vortex-summon': 1.45,
      'tumble-flip': 1.45,
      'divine-drop': 1.50,
      'meteor-slam': 1.25,
      'dimensional-warp': 1.25,
      'royal-ascend': 1.35,
      'holo-flip': 1.30
    };

    this.entrance = {
      active: true,
      style: chosenStyle,
      elapsed: 0,
      duration: durMap[chosenStyle] || 1.35,
      delayedAssemblyDone: false
    };
    const delayedBackReveal = new Set([
      'capsule-tarot-reveal',
      'capsule-lunar-eclipse',
      'capsule-card-deal'
    ]);
    if (this.activeCollection === 'capsules' && this.capsuleState.partAnim && !delayedBackReveal.has(chosenStyle)) {
      this.triggerCapsuleAssembly(chosenStyle === 'capsule-assembly' ? 1.45 : 1.25);
    }
    this.cameraShake = chosenStyle === 'meteor-slam' || chosenStyle === 'prism-impact' ? 0.24 : 0.08;
    this.bloomImpulse = 0.14 * this.vfxIntensity;
    this.auraUniforms.uBurst.value = 1.0;
    this.burstLife = 1.0;

    for (let i = 0; i < this.burstCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.5;
      const startR = 1.35 + Math.random() * 0.85;
      const speed = 2.2 + Math.random() * (3.8 + pIdx * 0.6);

      // Nacen en el anillo exterior de las alas (NUNCA tapan el avatar central!)
      this.burstPositions[i * 3] = Math.cos(theta) * startR;
      this.burstPositions[i * 3 + 1] = Math.sin(theta) * startR;
      this.burstPositions[i * 3 + 2] = 0.25 + Math.random() * 0.4;

      this.burstVelocities[i * 3] = Math.cos(theta) * Math.cos(phi) * speed;
      this.burstVelocities[i * 3 + 1] = Math.sin(theta) * Math.cos(phi) * speed + 0.8;
      this.burstVelocities[i * 3 + 2] = Math.sin(phi) * speed * 0.5;

      const c = cList[i % cList.length];
      this.burstColors[i * 3] = c.r;
      this.burstColors[i * 3 + 1] = c.g;
      this.burstColors[i * 3 + 2] = c.b;
    }

    this.burstPoints.geometry.attributes.position.needsUpdate = true;
    this.burstPoints.geometry.attributes.color.needsUpdate = true;
    this.burstPoints.material.opacity = 1.0;
  }

  setAssetVersion(buildId) {
    if (buildId) this.assetVersion = String(buildId);
  }

  // Adelanta solo las placas de la gente que va a salir (sus niveles); las demás se bajan si hacen falta.
  // Cuando los archivos salen de la copia externa se adelantan todas, porque no gastan el tráfico del servidor.
  async preloadPlates(collection = 'plaques', levels = []) {
    const capsules = collection === 'capsules', wanted = new Set(levels.map(levelToPlaqueIndex));
    const key = `${collection}:${[...wanted].sort().join()}`;
    if (this.preloadKey === key) return;
    this.preloadKey = key;
    try {
      const list = (capsules ? (await this.ensureCapsuleMetadata()).capsules : (await this.ensureMetadata()).plaques) || [];
      const rest = (await freeAssets()) ? list.filter((p) => !wanted.has(p.index)) : [];
      for (const p of [...list.filter((q) => wanted.has(q.index)), ...rest]) {
        if (this.preloadKey !== key) return; // cambió la lista o la colección
        await (capsules ? this.loadCapsuleModel(p) : this.loadPlaqueModel(p));
        await new Promise((r) => setTimeout(r, 80));
      }
      for (const fName of ['Cinzel', 'Orbitron', 'BebasNeue', 'Montserrat', 'PlayfairDisplay']) {
        await this.loadFont(fName);
      }
    } catch {
      this.preloadKey = ''; // precarga silenciosa en segundo plano: se reintenta con el siguiente cambio
    }
  }

  // Si la misma placa se pide dos veces a la vez (precarga y pantalla), se baja una sola vez
  once(key, load) {
    if (!this.loading) this.loading = new Map();
    if (!this.loading.has(key)) this.loading.set(key, load().finally(() => this.loading.delete(key)));
    return this.loading.get(key);
  }

  async ensureMetadata() {
    if (this.meta) return this.meta;
    const res = await fetch(`/models/plaques_meta.json?v=${encodeURIComponent(this.assetVersion)}`, { cache: 'no-store' });
    this.meta = await res.json();
    return this.meta;
  }

  async ensureCapsuleMetadata() {
    if (this.capsuleMeta) return this.capsuleMeta;
    const res = await fetch(`/models/capsules/capsules_meta.json?v=${encodeURIComponent(this.assetVersion)}`, { cache: 'no-store' });
    this.capsuleMeta = await res.json();
    return this.capsuleMeta;
  }

  setManualBackFlip(active) {
    this.manualBackFlip = Boolean(active);
  }

  triggerCapsuleAssembly(duration = 1.45) {
    this.capsuleAssembly = { active: true, elapsed: 0, duration };
  }

  /**
   * Transición cinematográfica de 2 fases para el carrusel de MVPs:
   * Fase 1: gira suavemente al REVERSO (@insommnia__ 180°)
   * Punto medio (180°): ejecuta onSwap() de forma 100% invisible detrás de la carta
   * Fase 2: gira de vuelta al FRENTE revelando el nuevo MVP con ensamblaje de piezas!
   */
  triggerMvpTransition(onSwap, style = 'auto-variety', favoritePool = []) {
    if (style === 'portal-reveal') {
      if (typeof onSwap === 'function') onSwap();
      this.entrance = { active: true, style: 'portal-reveal', elapsed: 0, duration: 0.72, delayedAssemblyDone: true };
      return;
    }

    const allStyles = [
      'tarot-flip',
      'coin-swap',
      'orbit-swap',
      'tumble-tarot',
      'vault-slide',
      'pendulum-flip',
      'zoom-tarot',
      'spiral-vortex',
      'curtain-flip',
      'royal-levitate'
    ];
    let chosen = style;
    if (style === 'favorites-variety') {
      const validFavs = Array.isArray(favoritePool)
        ? favoritePool.filter((x) => allStyles.includes(x))
        : [];
      const src = validFavs.length > 0 ? validFavs : allStyles;
      chosen = src[this.lastMvpTransIdx % src.length];
      this.lastMvpTransIdx++;
    } else if (!allStyles.includes(chosen)) {
      chosen = allStyles[this.lastMvpTransIdx % allStyles.length];
      this.lastMvpTransIdx++;
    }
    const durMap = {
      'tarot-flip': 2.00,
      'coin-swap': 1.90,
      'orbit-swap': 2.15,
      'tumble-tarot': 2.05,
      'vault-slide': 2.10,
      'pendulum-flip': 2.15,
      'zoom-tarot': 2.10,
      'spiral-vortex': 2.25,
      'curtain-flip': 2.15,
      'royal-levitate': 2.20
    };

    this.entrance.active = false;
    this.mvpTransition = {
      active: true,
      style: chosen,
      elapsed: 0,
      duration: durMap[chosen] || 2.1,
      swapped: false,
      assemblyFired: false,
      onSwap
    };
    this.auraUniforms.uBurst.value = Math.max(this.auraUniforms.uBurst.value, 0.55);
  }

  createCapsuleEnergyShader(energyTex, mode = 5) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMode: { value: mode },
        uStrength: { value: 1.0 },
        uScanner: { value: 1.0 },
        uTilt: { value: new THREE.Vector2(0, 0) },
        uMask: { value: energyTex },
        uColor1: { value: new THREE.Color('#38bdf8') },
        uColor2: { value: new THREE.Color('#f472b6') },
        uColor3: { value: new THREE.Color('#facc15') },
        uNeonColor: { value: new THREE.Color('#38bdf8') },
        uUseCustomNeon: { value: 0.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        uniform float uTime;
        uniform float uMode;
        uniform float uStrength;
        uniform float uScanner;
        uniform vec2 uTilt;
        uniform sampler2D uMask;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        uniform vec3 uColor3;
        uniform vec3 uNeonColor;
        uniform float uUseCustomNeon;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.05 + vec2(13.1, 7.7);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          if (uStrength <= 0.01) discard;
          vec4 m = texture2D(uMask, vUv);
          float alphaM = m.a;
          if (alphaM < 0.05) discard;

          float tubeMask = m.r * alphaM;
          float accentMask = m.g * alphaM;
          float glassMask = m.b * alphaM;
          if (tubeMask + accentMask + glassMask < 0.03) discard;

          vec3 V = normalize(vViewPos);
          vec3 N = normalize(vNormalView);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);

          vec3 baseC1 = mix(uColor1, uNeonColor, uUseCustomNeon);
          vec3 baseC2 = mix(uColor2, mix(uNeonColor, vec3(1.0), 0.35), uUseCustomNeon * 0.75);
          vec3 outCol = vec3(0.0);

          // 1. TUBOS DE ENERGÍA LATERALES E INFERIORES (PROGRESIVO NV. 1 -> NV. 50!)
          if (tubeMask > 0.04) {
            if (uMode < 0.5) {
              // Tier 1: Latido rubí profundo subiendo lentamente
              float pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(vUv.y * 9.0 + uTime * 2.2), 2.0);
              outCol += baseC1 * pulse * tubeMask * 0.42;
            } else if (uMode < 1.5) {
              // Tier 2: Corriente de plasma zafiro continua ascendente
              float stream = pow(0.5 + 0.5 * sin(vUv.y * 16.0 + uTime * 3.6 + sin(vUv.x * 12.0)), 2.2);
              float core = 0.32 + 0.68 * stream;
              outCol += mix(baseC2, baseC1, stream) * core * tubeMask * 0.52;
            } else if (uMode < 2.5) {
              // Tier 3: Oro líquido 24K fluyendo con destellos cálidos
              float wave = 0.5 + 0.5 * sin(vUv.y * 14.0 + uTime * 3.0 - vUv.x * 4.0);
              float molten = fbm(vec2(vUv.x * 8.0, vUv.y * 10.0 + uTime * 0.95));
              outCol += mix(baseC2, uColor3, molten * 0.7 + wave * 0.3) * (0.35 + 0.65 * molten) * tubeMask * 0.54;
            } else if (uMode < 3.5) {
              // Tier 4 (MVP): Circuitos cuánticos diamante con pulsos eléctricos rápidos
              float circuit = pow(0.5 + 0.5 * sin(vUv.y * 24.0 + uTime * 4.8), 3.0);
              float spark = pow(noise(vec2(vUv.x * 16.0, vUv.y * 18.0 + uTime * 2.2)), 3.0);
              outCol += mix(baseC1, vec3(0.92, 0.98, 1.0), spark * 0.65) * (0.35 + 0.65 * circuit + spark * 0.5) * tubeMask * 0.56;
            } else if (uMode < 4.5) {
              // Tier 5 (Nv. 40-44 Núcleo Cósmico): Nebulosa galáctica de alto contraste + rayos de plasma cian/magenta + estrellas vivas!
              vec2 flowUv = vec2(vUv.x * 6.5, vUv.y * 8.5 - uTime * 1.45);
              float warp = fbm(flowUv + vec2(sin(uTime * 0.65) * 0.9, cos(uTime * 0.50) * 0.7));
              float nebA = fbm(vec2(vUv.x * 8.0 + warp * 2.2, vUv.y * 10.5 - uTime * 1.85 + warp * 1.8));
              float nebB = fbm(vec2(vUv.x * 12.0 - warp * 1.9, vUv.y * 13.0 + uTime * 1.35));
              float cloud = smoothstep(0.24, 0.76, nebA);
              // Venas de plasma eléctrico corriendo rápidamente por los 4 tubos de cristal
              float arc1 = pow(max(0.0, sin(vUv.y * 22.0 - uTime * 4.4 + warp * 6.0)), 6.0);
              float arc2 = pow(max(0.0, sin(vUv.x * 18.0 + vUv.y * 14.0 + uTime * 3.6 - nebB * 5.0)), 6.0);
              // Estrellas titilantes dentro de la nebulosa de los tubos
              vec2 stCell = floor(vec2(vUv.x * 46.0, vUv.y * 62.0 - uTime * 1.2));
              vec2 stF = fract(vec2(vUv.x * 46.0, vUv.y * 62.0 - uTime * 1.2)) - 0.5;
              float stRnd = hash(stCell);
              float star = stRnd > 0.86
                ? exp(-dot(stF, stF) * 42.0) * pow(0.5 + 0.5 * sin(uTime * 5.5 + stRnd * 40.0), 3.0)
                : 0.0;
              vec3 nebCol = mix(baseC1, baseC2, smoothstep(0.22, 0.78, nebB));
              nebCol = mix(nebCol, uColor3, cloud * 0.65);
              outCol += (nebCol * (0.30 + 0.95 * cloud) + mix(baseC2, vec3(1.0), 0.45) * (arc1 * 0.78 + arc2 * 0.55) + vec3(0.95, 0.98, 1.0) * star * 1.25) * tubeMask * 0.76;
            } else {
              // Tier 6 (Supremo Nv 45-50): Prisma líquido arcoíris fluyendo a alta energía!
              float flow = fbm(vec2(vUv.x * 7.0, vUv.y * 9.5 + uTime * 1.35));
              float phase = vUv.y * 7.5 + vUv.x * 3.0 + flow * 3.5 - uTime * 2.1 + uTilt.y * 2.4;
              vec3 prism = 0.5 + 0.5 * cos(phase + vec3(0.0, 2.094, 4.188));
              float pMin = min(prism.r, min(prism.g, prism.b));
              prism = clamp((prism - pMin * 0.45) * 1.35, 0.0, 1.0);
              vec3 finalTube = mix(prism, baseC1, uUseCustomNeon * 0.55);
              outCol += finalTube * (0.42 + 0.78 * flow) * tubeMask * 0.68;
            }
          }

          // 2. ACENTOS DE ALAS DE CRISTAL, CORONA, ANILLO Y GEMA DE NIVEL (PROGRESIVO)
          if (accentMask > 0.04) {
            float diag = vUv.x * 1.6 + vUv.y * 1.1 + uTilt.y * 0.95 + uTilt.x * 0.6;
            float glintPos = fract(uTime * (0.20 + uMode * 0.03) + uTilt.y * 0.25);
            float glint = exp(-pow((vUv.x * 0.75 + vUv.y * 0.55 - glintPos * 1.65 + 0.18) * 9.0, 2.0));
            vec3 accCol = mix(baseC1, baseC2, 0.5 + 0.5 * sin(diag * 5.0 - uTime * 1.4));
            if (uMode >= 4.5) {
              vec3 holo = 0.5 + 0.5 * cos((diag * 6.0 + fresnel * 3.0 - uTime * 1.45) + vec3(0.0, 2.094, 4.188));
              float hMin = min(holo.r, min(holo.g, holo.b));
              holo = clamp((holo - hMin * 0.5) * 1.35, 0.0, 1.0);
              accCol = mix(accCol, holo, 0.85);
            } else if (uMode >= 3.0) {
              float diamondSpark = pow(noise(vUv * 42.0 + vec2(uTime * 0.8, -uTime * 0.6)), 5.0);
              accCol += vec3(0.85, 0.96, 1.0) * diamondSpark * 0.75;
            }
            float accPow = (0.14 + uMode * 0.035) * (0.45 * fresnel + 0.55 * pow(glint, 2.0) + 0.15);
            outCol += accCol * accentMask * accPow;
          }

          // 3. ESCÁNER LÁSER BIOMÉTRICO + MICRO-POLVO CÓSMICO SOBRE CRISTAL INTERIOR (NUNCA SOBRE AVATAR NI NOMBRE!)
          if (glassMask > 0.04) {
            if (uMode >= 3.5 && uMode < 4.5) {
              // Nebulosa sutil + estrellas titilando suavemente dentro del cristal ahumado en Nivel 40-44!
              float gNeb = smoothstep(0.32, 0.82, fbm(vUv * 5.5 + vec2(uTime * 0.25, -uTime * 0.42)));
              vec2 gCell = floor(vUv * 38.0);
              vec2 gF = fract(vUv * 38.0) - 0.5;
              float gR = hash(gCell);
              float gStar = gR > 0.92
                ? exp(-dot(gF, gF) * 52.0) * pow(0.5 + 0.5 * sin(uTime * 4.2 + gR * 50.0), 3.0)
                : 0.0;
              outCol += (mix(baseC1, baseC2, gNeb) * gNeb * 0.16 + vec3(0.92, 0.97, 1.0) * gStar * 0.55) * glassMask;
            }
            if (uScanner > 0.5) {
              // Barrido periódico cada ~4.2s de arriba a abajo
              float cycle = fract(uTime * 0.24);
              if (cycle < 0.42) {
                float scanY = mix(0.08, 0.92, cycle / 0.42);
                float dist = abs(vUv.y - scanY);
                float beam = exp(-dist * dist * 1600.0);
                float trail = smoothstep(0.11, 0.0, scanY - vUv.y) * step(vUv.y, scanY) * 0.22;
                vec3 scanCol = uMode >= 4.5
                  ? (0.5 + 0.5 * cos(vUv.x * 6.0 - uTime * 2.0 + vec3(0.0, 2.094, 4.188)))
                  : mix(baseC1, vec3(0.9, 0.98, 1.0), 0.35);
                outCol += scanCol * (beam * 0.48 + trail * 0.24) * glassMask * (0.55 + uMode * 0.09);
              }
            }
          }

          vec3 finalCol = min(outCol * uStrength, vec3(0.62));
          float outAlpha = clamp(max(finalCol.r, max(finalCol.g, finalCol.b)), 0.0, 0.85);
          if (outAlpha < 0.008) discard;
          gl_FragColor = vec4(finalCol, outAlpha);
        }
      `
    });
  }

  createCapsuleBackShader(backMaskTex, mode = 5) {
    // Shader animado progresivo para el reverso artístico (@insommnia__ vitral lunar estilo tarjeta X)
    // Canal R = luna llena y cielo estrellado | Canal G = flores/arcos vitral y columnas | Canal B = protección facial 100% nítida!
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMode: { value: mode },
        uStrength: { value: 1.0 },
        uTilt: { value: new THREE.Vector2(0, 0) },
        uMask: { value: backMaskTex },
        uColor1: { value: new THREE.Color('#38bdf8') },
        uColor2: { value: new THREE.Color('#f472b6') },
        uColor3: { value: new THREE.Color('#facc15') }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        uniform float uTime;
        uniform float uMode;
        uniform float uStrength;
        uniform vec2 uTilt;
        uniform sampler2D uMask;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        uniform vec3 uColor3;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          if (uStrength <= 0.01) discard;
          vec4 m = texture2D(uMask, vUv);
          float alphaM = m.a;
          if (alphaM < 0.05) discard;

          // Protección estricta del rostro y cabello de @insommnia__: JAMÁS se lava ni tapa con brillo!
          float faceSafe = 1.0 - smoothstep(0.08, 0.52, m.b);
          if (faceSafe <= 0.01) discard;

          float moonSky = m.r * alphaM * faceSafe;
          float stainedGlass = m.g * alphaM * faceSafe;
          if (moonSky + stainedGlass < 0.02) discard;

          vec3 V = normalize(vViewPos);
          vec3 N = normalize(vNormalView);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.0);
          vec3 outCol = vec3(0.0);

          // 1. LUNA LLENA, RAYOS LUNARES Y POLVO ESTELAR / NEBULOSA DETRÁS DE @insommnia__
          if (moonSky > 0.03) {
            float lunarBreath = 0.55 + 0.45 * sin(uTime * 1.45);
            vec2 mc = vUv - vec2(0.5, 0.37);
            float ma = atan(mc.y, mc.x);
            float mr = length(mc);

            // Brillo lunar base (crece desde Tier 1 a Tier 6)
            vec3 moonTint = mix(vec3(0.82, 0.88, 1.0), uColor3, uMode >= 2.0 ? 0.35 : 0.12);
            outCol += moonTint * lunarBreath * moonSky * (0.14 + uMode * 0.035);

            // Tier 3+: Rayos lunares suaves girando alrededor de la luna
            if (uMode >= 2.0) {
              float rays = pow(max(0.0, 0.5 + 0.5 * sin(ma * 10.0 + uTime * 0.55)), 4.0) * smoothstep(0.32, 0.05, mr);
              outCol += mix(uColor3, uColor1, 0.45) * rays * moonSky * 0.32;
            }
            // Tier 4+: Estrellas titilantes en el cielo nocturno
            if (uMode >= 3.0) {
              vec2 cell = floor(vUv * 42.0);
              vec2 f = fract(vUv * 42.0) - 0.5;
              float rnd = hash(cell);
              if (rnd > 0.88) {
                float tw = pow(0.5 + 0.5 * sin(uTime * (2.5 + rnd * 4.0) + rnd * 31.0), 4.0);
                float star = exp(-dot(f, f) * 48.0) * tw;
                outCol += vec3(0.95, 0.98, 1.0) * star * moonSky * 0.85;
              }
            }
            // Tier 5+: Nebulosa aurora cósmica animada en el cielo lunar
            if (uMode >= 4.0) {
              float n1 = noise(vUv * 6.5 + vec2(uTime * 0.25, -uTime * 0.18));
              float n2 = noise(vUv * 10.5 - vec2(uTime * 0.32, uTime * 0.20));
              vec3 aur = mix(uColor1, uColor2, n2);
              if (uMode >= 5.0) {
                vec3 pr = 0.5 + 0.5 * cos(vUv.x * 5.0 + vUv.y * 4.0 - uTime * 0.9 + vec3(0.0, 2.094, 4.188));
                aur = mix(aur, pr, 0.55);
              }
              outCol += aur * n1 * moonSky * 0.38;
            }
          }

          // 2. VITRAL ART NOUVEAU, FLORES DE LOTO Y COLUMNAS -> FOIL HOLOGRÁFICO TAROT ESTILO X!
          if (stainedGlass > 0.03) {
            float diag = vUv.x * 1.9 + vUv.y * 1.45 - uTilt.y * 1.65 + uTilt.x * 0.85;
            float band = pow(max(0.0, 0.5 + 0.5 * sin(diag * 7.2 - uTime * 1.55)), 2.6);
            float sweepPos = fract(uTime * 0.22 - uTilt.y * 0.35);
            float sweep = exp(-pow((vUv.x * 0.7 + vUv.y * 0.65 - sweepPos * 1.7 + 0.2) * 8.5, 2.0));

            vec3 rainbow = 0.5 + 0.5 * cos((diag * 5.2 + fresnel * 2.5 - uTime * 1.1) + vec3(0.0, 2.094, 4.188));
            float rMin = min(rainbow.r, min(rainbow.g, rainbow.b));
            rainbow = clamp((rainbow - rMin * 0.45) * 1.38, 0.0, 1.0);

            vec3 tierTint = mix(uColor1, uColor2, 0.5 + 0.5 * sin(diag * 3.8 + uTime * 0.9));
            float rainbowMix = clamp((uMode - 1.0) * 0.24, 0.12, 1.0);
            vec3 foilCol = mix(tierTint, rainbow, rainbowMix);

            float foilStrength = (0.14 + uMode * 0.065) * (band * 0.55 + sweep * 0.65 + fresnel * 0.30);
            outCol += foilCol * stainedGlass * foilStrength;
          }

          vec3 finalCol = min(outCol * uStrength, vec3(0.55));
          float alpha = clamp(max(finalCol.r, max(finalCol.g, finalCol.b)), 0.0, 0.82);
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(finalCol, alpha);
        }
      `
    });
  }

  enhanceCapsuleMaterial(mat, pal = CAPSULE_VFX_PALETTES[6]) {
    if (!mat) return;
    const matName = String(mat.name || '');
    mat.transparent = true;
    mat.alphaTest = 0.015;
    if (matName.startsWith('CapFront_')) {
      const g = pal.albedoGain ?? 1.0;
      mat.color.setRGB(g, g, g);
      mat.metalness = 0.24;
      mat.roughness = 0.50;
      if ('clearcoat' in mat) mat.clearcoat = 0.0;
      mat.envMapIntensity = 0.64;
      mat.side = THREE.FrontSide;
      mat.depthWrite = true;
      if (mat.normalScale) mat.normalScale.set(1.2, 1.2);
      // Protección antirreflejo en cavidades oscuras de obsidiana (nameplate/hueco avatar)
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          float plaqueLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float darkMask = smoothstep(0.035, 0.16, plaqueLum);
          roughnessFactor = mix(0.92, max(roughnessFactor, 0.38), darkMask);
          `
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;',
          `
          vec3 totalSpecular = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * mix(0.08, 1.0, darkMask);
          `
        );
      };
      mat.customProgramCacheKey = () => 'capsule-front-antiglare-v1';
    } else if (matName.startsWith('CapBack_')) {
      // Reverso artístico (@insommnia__ vitral lunar): tonos de piel y colores del vitral 100% vivos y fieles!
      mat.color.setRGB(1.08, 1.08, 1.08);
      mat.metalness = 0.12;
      mat.roughness = 0.56;
      if ('clearcoat' in mat) mat.clearcoat = 0.0;
      mat.envMapIntensity = 0.46;
      mat.side = THREE.FrontSide;
      mat.depthWrite = true;
      if (mat.normalScale) mat.normalScale.set(0.85, 0.85);
    } else {
      // CapSide_*: grosor metálico 3D de cada pieza articulada
      mat.metalness = 0.82;
      mat.roughness = 0.24;
      mat.envMapIntensity = 1.05;
      mat.side = THREE.DoubleSide;
      mat.depthWrite = true;
    }
    mat.needsUpdate = true;
  }

  createCapsuleAccentShader(partAlphaMap, mode = 5) {
    // Shader holográfico progresivo propio de cada pieza 3D completa (corona, alas, aro, gema) usando su propia textura alfa!
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMode: { value: mode },
        uStrength: { value: 1.0 },
        uTilt: { value: new THREE.Vector2(0, 0) },
        uPartMap: { value: partAlphaMap },
        uColor1: { value: new THREE.Color('#38bdf8') },
        uColor2: { value: new THREE.Color('#f472b6') },
        uColor3: { value: new THREE.Color('#facc15') },
        uNeonColor: { value: new THREE.Color('#38bdf8') },
        uUseCustomNeon: { value: 0.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        uniform float uTime;
        uniform float uMode;
        uniform float uStrength;
        uniform vec2 uTilt;
        uniform sampler2D uPartMap;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        uniform vec3 uColor3;
        uniform vec3 uNeonColor;
        uniform float uUseCustomNeon;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          if (uStrength <= 0.01) discard;
          vec4 tex = texture2D(uPartMap, vUv);
          if (tex.a < 0.15) discard;
          float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          // Solo las zonas brillantes/cristalinas/metálicas reciben destello prisma (nunca las zonas oscuras!)
          float brightMask = smoothstep(0.18, 0.62, lum) * tex.a;
          if (brightMask < 0.04) discard;

          vec3 V = normalize(vViewPos);
          vec3 N = normalize(vNormalView);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);

          vec3 baseC1 = mix(uColor1, uNeonColor, uUseCustomNeon);
          vec3 baseC2 = mix(uColor2, mix(uNeonColor, vec3(1.0), 0.35), uUseCustomNeon * 0.75);

          float diag = vUv.x * 1.8 + vUv.y * 1.3 + uTilt.y * 1.15 + uTilt.x * 0.65;
          float glintPos = fract(uTime * (0.22 + uMode * 0.03) + uTilt.y * 0.25);
          float glint = exp(-pow((vUv.x * 0.72 + vUv.y * 0.58 - glintPos * 1.65 + 0.18) * 8.5, 2.0));

          vec3 col = mix(baseC1, baseC2, 0.5 + 0.5 * sin(diag * 5.0 - uTime * 1.4));
          float extraEnergy = 0.0;
          if (uMode >= 4.5) {
            vec3 holo = 0.5 + 0.5 * cos((diag * 6.0 + fresnel * 3.0 - uTime * 1.55) + vec3(0.0, 2.094, 4.188));
            float hMin = min(holo.r, min(holo.g, holo.b));
            holo = clamp((holo - hMin * 0.45) * 1.35, 0.0, 1.0);
            col = mix(col, holo, 0.85);
          } else if (uMode >= 3.5) {
            // Tier 5 (Nv. 40-44): Corriente de nebulosa galáctica + destellos estelares recorriendo las alas y corona!
            float wave = 0.5 + 0.5 * sin(vUv.x * 9.5 + vUv.y * 8.0 - uTime * 2.6 + noise(vUv * 6.0 + uTime * 0.8) * 3.5);
            float pulse = pow(wave, 2.4);
            vec2 sCell = floor(vUv * 32.0);
            vec2 sF = fract(vUv * 32.0) - 0.5;
            float sR = hash(sCell);
            float twinkle = sR > 0.84
              ? exp(-dot(sF, sF) * 44.0) * pow(0.5 + 0.5 * sin(uTime * 5.2 + sR * 37.0), 3.0)
              : 0.0;
            col = mix(baseC1, mix(baseC2, uColor3, pulse), 0.5 + 0.5 * sin(diag * 6.0 - uTime * 2.1));
            col += vec3(0.95, 0.98, 1.0) * twinkle * 1.35;
            extraEnergy = pulse * 0.42 + twinkle * 0.55;
          } else if (uMode >= 3.0) {
            float spark = pow(noise(vUv * 36.0 + vec2(uTime * 0.9, -uTime * 0.7)), 5.0);
            col += vec3(0.88, 0.96, 1.0) * spark * 0.65;
          }

          float powAmt = (0.14 + uMode * 0.04) * (0.40 * fresnel + 0.65 * pow(glint, 2.0) + 0.14) + extraEnergy;
          vec3 outCol = min(col * brightMask * powAmt * uStrength, vec3(0.58));
          float alpha = clamp(max(outCol.r, max(outCol.g, outCol.b)), 0.0, 0.78);
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(outCol, alpha);
        }
      `
    });
  }

  async loadCapsuleModel(capMeta) {
    const idx = capMeta.index;
    return this.capsuleCache.get(idx) || this.once(`capsule:${idx}`, () => this.buildCapsuleModel(capMeta));
  }

  async buildCapsuleModel(capMeta) {
    const idx = capMeta.index;
    const gltf = await loadAsset(capMeta.glbUrl, (u) => this.gltfLoader.loadAsync(u));
    const sceneGroup = gltf.scene;

    const energyTex = await loadAsset(capMeta.energyMaskUrl, (u) => this.texLoader.loadAsync(u));
    energyTex.flipY = false;
    this.capsuleEnergyTexCache.set(idx, energyTex);

    if (!this.capsuleBackMaskTex) {
      const bmTex = await loadAsset(capMeta.backMaskUrl, (u) => this.texLoader.loadAsync(u));
      bmTex.flipY = false;
      this.capsuleBackMaskTex = bmTex;
    }

    const pal = CAPSULE_VFX_PALETTES[idx] || CAPSULE_VFX_PALETTES[6];
    const energyMat = this.createCapsuleEnergyShader(energyTex, pal.mode);
    const backHoloMat = this.createCapsuleBackShader(this.capsuleBackMaskTex, pal.mode);
    const accentMats = [];

    const partsMap = new Map();
    const overlays = [];

    // Registrar cada pieza independiente SIN borrar su posición de pivote local exportada por Blender!
    for (const topObj of sceneGroup.children) {
      if (topObj.name && topObj.name.startsWith('Part_')) {
        partsMap.set(topObj.name, {
          obj: topObj,
          restPos: topObj.position.clone(),
          restRot: topObj.rotation.clone(),
          restScale: topObj.scale.clone()
        });
      }
    }

    sceneGroup.traverse((child) => {
      if (!child.isMesh) return;
      const matName = child.material && !Array.isArray(child.material) ? String(child.material.name || '') : '';
      const isFrameFront = matName.startsWith('CapFront_Frame');
      const isAccentFront =
        matName.startsWith('CapFront_Crown') ||
        matName.startsWith('CapFront_Wing') ||
        matName.startsWith('CapFront_Ring') ||
        matName.startsWith('CapFront_Level');
      const isBack = matName.startsWith('CapBack_');

      if (Array.isArray(child.material)) child.material.forEach((m) => this.enhanceCapsuleMaterial(m, pal));
      else this.enhanceCapsuleMaterial(child.material, pal);

      if (isFrameFront && child.geometry && child.geometry.attributes.uv) {
        child.renderOrder = 2;
        const overlay = new THREE.Mesh(child.geometry, energyMat);
        overlay.position.copy(child.position);
        overlay.position.y += 0.005;
        overlay.renderOrder = 3;
        overlays.push({ parent: child.parent, mesh: overlay });
      } else if (isAccentFront && child.geometry && child.geometry.attributes.uv && child.material?.map) {
        child.renderOrder = 2;
        const accMat = this.createCapsuleAccentShader(child.material.map, pal.mode);
        accentMats.push(accMat);
        const overlay = new THREE.Mesh(child.geometry, accMat);
        overlay.position.copy(child.position);
        overlay.position.y += 0.005;
        overlay.renderOrder = 3;
        overlays.push({ parent: child.parent, mesh: overlay });
      } else if (isBack && child.geometry && child.geometry.attributes.uv) {
        child.renderOrder = 2;
        const backOverlay = new THREE.Mesh(child.geometry, backHoloMat);
        backOverlay.position.copy(child.position);
        backOverlay.position.y -= 0.005;
        backOverlay.renderOrder = 3;
        overlays.push({ parent: child.parent, mesh: backOverlay });
      } else {
        child.renderOrder = 1;
      }
    });
    overlays.forEach(({ parent, mesh }) => parent.add(mesh));

    const wrapper = new THREE.Group();
    sceneGroup.position.set(0, 0, 0);
    sceneGroup.rotation.x = Math.PI / 2;
    wrapper.add(sceneGroup);

    const entry = { group: wrapper, partsMap, energyMat, accentMats, backHoloMat, index: idx };
    this.capsuleCache.set(idx, entry);
    return entry;
  }

  async loadFont(fontName) {
    const key = FONT_MAP[fontName] ? fontName : 'Cinzel';
    if (this.fontCache.has(key)) return this.fontCache.get(key);
    const font = await loadAsset(FONT_MAP[key], (u) => this.fontLoader.loadAsync(u));
    this.fontCache.set(key, font);
    return font;
  }

  async loadPlaqueModel(plaqueMeta) {
    const idx = plaqueMeta.index;
    return this.glbCache.get(idx) || this.once(`plaque:${idx}`, () => this.buildPlaqueModel(plaqueMeta));
  }

  async buildPlaqueModel(plaqueMeta) {
    const idx = plaqueMeta.index;
    const gltf = await loadAsset(plaqueMeta.glbUrl, (u) => this.gltfLoader.loadAsync(u));
    const sceneGroup = gltf.scene;

    const holoTex = await loadAsset(plaqueMeta.holoMaskUrl, (u) => this.texLoader.loadAsync(u));
    holoTex.flipY = false;
    this.holoTexCache.set(idx, holoTex);

    const holoOverlayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        ...this.holoUniforms,
        uMask: { value: holoTex }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        uniform float uTime;
        uniform float uStrength;
        uniform vec2 uTilt;
        uniform sampler2D uMask;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        uniform vec3 uColor3;
        uniform float uRainbow;

        void main() {
          vec4 m = texture2D(uMask, vUv);
          float maskVal = m.r * m.a;
          if (maskVal < 0.05 || uStrength <= 0.01) discard;

          vec3 V = normalize(vViewPos);
          vec3 N = normalize(vNormalView);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);

          float diag = vUv.x * 1.35 + vUv.y * 0.95 + uTilt.y * 0.75 + uTilt.x * 0.5;
          float wave = sin(diag * 7.5 - uTime * 1.35);
          float band = pow(max(0.0, 0.5 + 0.5 * wave), 3.2);

          float sweepPos = fract(uTime * 0.22 + uTilt.y * 0.24);
          float glintSweep = exp(-pow((vUv.x * 0.8 + vUv.y * 0.5 - sweepPos * 1.6 + 0.15) * 10.0, 2.0));

          vec3 rainbow = 0.5 + 0.5 * cos((diag * 4.8 + fresnel * 2.8 - uTime * 0.85) + vec3(0.0, 2.094, 4.188));
          // Saturar arcoíris y quitar componente blanco grisáceo para que solo tiña con prisma puro
          float rMin = min(rainbow.r, min(rainbow.g, rainbow.b));
          rainbow = clamp((rainbow - rMin * 0.55) * 1.35, 0.0, 1.0);
          vec3 tierCol = mix(uColor1, uColor2, 0.5 + 0.5 * sin(diag * 4.0 + uTime));
          vec3 finalCol = mix(tierCol, rainbow, uRainbow);

          // Banda prisma fina y cromática (CERO velo lechoso sobre celeste o plateado!)
          float narrowGlint = pow(glintSweep, 2.4);
          float intensity = min(0.20, (band * 0.14 + fresnel * 0.14 + narrowGlint * 0.28) * maskVal * uStrength);
          vec3 outRgb = finalCol * intensity;
          gl_FragColor = vec4(min(outRgb, vec3(0.22)), intensity);
        }
      `
    });

    const pal = TIER_VFX_PALETTES[idx] || TIER_VFX_PALETTES[6];
    const overlays = [];
    sceneGroup.traverse((child) => {
      if (child.isMesh) {
        const matName = child.material && !Array.isArray(child.material) ? String(child.material.name || '') : '';
        const isFront = matName.startsWith('MatFront');
        const isBack = matName.startsWith('MatBack');

        if (Array.isArray(child.material)) child.material.forEach((mat) => this.enhanceMaterial(mat, pal));
        else this.enhanceMaterial(child.material, pal);

        // Solo el frente principal (MatFront) recibe el shader holográfico; MatBack conserva su sello grabado 3D limpio!
        if (isFront && child.geometry && child.geometry.attributes.uv) {
          child.renderOrder = 2;
          const holoClone = new THREE.Mesh(child.geometry, holoOverlayMat);
          holoClone.position.copy(child.position);
          holoClone.position.z += 0.005;
          holoClone.renderOrder = 3;
          overlays.push({ parent: child.parent, mesh: holoClone });
        } else if (isBack) {
          child.renderOrder = 2;
        } else {
          child.renderOrder = 1;
        }
      }
    });
    overlays.forEach(({ parent, mesh }) => parent.add(mesh));

    // CRÍTICO: corregir conversión Blender (Z-up) -> glTF/Three.js (Y-up)!
    // En Blender la placa estaba en XY mirando a +Z; glTF exportó (x, z, -y).
    // Rotar +90° en X devuelve exactamente (x, y, z) erguida frente a la cámara!
    const wrapper = new THREE.Group();
    sceneGroup.position.set(0, 0, 0);
    sceneGroup.traverse((child) => {
      if (child.parent === sceneGroup) {
        child.position.set(0, 0, 0);
      }
    });
    sceneGroup.rotation.x = Math.PI / 2;
    wrapper.add(sceneGroup);

    const entry = { group: wrapper, holoMat: holoOverlayMat };
    this.glbCache.set(idx, entry);
    return entry;
  }

  enhanceMaterial(mat, pal = TIER_VFX_PALETTES[6]) {
    if (!mat) return;
    const matName = String(mat.name || '');
    mat.transparent = true;
    mat.alphaTest = 0.015;
    if (matName.startsWith('MatFront')) {
      const g = pal.albedoGain ?? 1.0;
      mat.color.setRGB(g, g, g);
      mat.metalness = 0.20;
      mat.roughness = 0.54;
      if ('clearcoat' in mat) mat.clearcoat = 0.0;
      mat.envMapIntensity = 0.58;
      mat.side = THREE.FrontSide;
      mat.depthWrite = true;
      if (mat.normalScale) mat.normalScale.set(1.25, 1.25);
      // Protección inteligente antirreflejo:
      // - Alas, corona, oro 24K y gemas brillan al 100% con luz de estudio
      // - Solo las cavidades negras de obsidiana (nameplate/hueco avatar) suprimen el reflejo blanco para jamás borrar letras!
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          float plaqueLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float darkMask = smoothstep(0.035, 0.16, plaqueLum);
          roughnessFactor = mix(0.92, max(roughnessFactor, 0.38), darkMask);
          `
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;',
          `
          vec3 totalSpecular = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * mix(0.08, 1.0, darkMask);
          `
        );
      };
      mat.customProgramCacheKey = () => 'plaque-front-smart-antiglare-v2';
      if (mat.emissiveMap) {
        mat.emissive = new THREE.Color('#ffffff');
        mat.emissiveIntensity = pal.emissive ?? 0.06;
      }
    } else if (matName.startsWith('MatBack')) {
      // Reverso grabado de medallón coleccionista bien iluminado al girar 180°/360°
      mat.color.setRGB(1.22, 1.22, 1.22);
      mat.metalness = 0.40;
      mat.roughness = 0.34;
      if ('clearcoat' in mat) mat.clearcoat = 0.0;
      mat.envMapIntensity = 1.05;
      mat.side = THREE.FrontSide;
      mat.depthWrite = true;
      if (mat.normalScale) mat.normalScale.set(1.4, 1.4);
    } else {
      // Capas de espesor lateral 3D: metal pulido luminoso visible desde cualquier ángulo
      mat.metalness = 0.80;
      mat.roughness = 0.24;
      mat.envMapIntensity = 1.05;
      mat.side = THREE.DoubleSide;
      mat.depthWrite = true;
    }
    mat.needsUpdate = true;
  }

  rebuildOrbitShards(pal, accentOverride) {
    while (this.orbitShardsGroup.children.length > 0) {
      const ch = this.orbitShardsGroup.children.pop();
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }
    this.orbitShards = [];
    if (!pal.shards) return;

    const shardMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(accentOverride || pal.c1),
      emissive: new THREE.Color(pal.c2),
      emissiveIntensity: 0.32,
      metalness: 0.35,
      roughness: 0.08,
      clearcoat: 1.0,
      iridescence: pal.mode >= 4 ? 1.0 : 0.4,
      iridescenceIOR: 1.48,
      iridescenceThicknessRange: [160, 780],
      transparent: true,
      opacity: 0.85
    });

    for (let i = 0; i < pal.shards; i++) {
      const geo = new THREE.OctahedronGeometry(0.10 + (i % 3) * 0.025, 0);
      const mesh = new THREE.Mesh(geo, shardMat);
      mesh.scale.set(0.52, 1.7, 0.52);
      const angle = (i / pal.shards) * Math.PI * 2;
      const rx = 2.45 + (i % 2) * 0.42;
      const ry = 2.15 + ((i + 1) % 2) * 0.38;
      mesh.userData = { angle, rx, ry, z: -0.35 + (i % 3) * 0.24, phase: i * 0.8 };
      this.orbitShardsGroup.add(mesh);
      this.orbitShards.push(mesh);
    }
  }

  /**
   * Inyecta reflejo holográfico animado en las letras 3D manteniendo su color base exacto
   * y armonizándolo con los colores del fondo/tier.
   */
  applyHoloTextShader(mat) {
    const shared = this.textHoloUniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uHoloTime = shared.uTime;
      shader.uniforms.uHoloTilt = shared.uTilt;
      shader.uniforms.uHoloC1 = shared.uColor1;
      shader.uniforms.uHoloC2 = shared.uColor2;
      shader.uniforms.uHoloC3 = shared.uColor3;
      shader.uniforms.uHoloAmt = shared.uHoloAmount;
      shader.uniforms.uHoloRainbow = shared.uRainbow;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vTextWorldPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vTextWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vTextWorldPos;
           uniform float uHoloTime;
           uniform vec2 uHoloTilt;
           uniform vec3 uHoloC1;
           uniform vec3 uHoloC2;
           uniform vec3 uHoloC3;
           uniform float uHoloAmt;
           uniform float uHoloRainbow;`
        )
        .replace(
          '#include <dithering_fragment>',
          `float diagT = vTextWorldPos.x * 2.5 + vTextWorldPos.y * 1.8 + uHoloTilt.y * 2.2 - uHoloTime * 1.3;
           vec3 prismT = 0.5 + 0.5 * cos(diagT + vec3(0.0, 2.094, 4.188));
           vec3 bgBlend = mix(uHoloC1, mix(uHoloC2, uHoloC3, 0.5 + 0.5 * sin(diagT * 0.7)), 0.5 + 0.5 * cos(diagT * 0.5));
           vec3 holoHue = mix(bgBlend, prismT, uHoloRainbow);
           float sweepT = pow(max(0.0, 0.5 + 0.5 * sin(diagT * 1.35)), 4.0);
           // Mantiene el color elegido + holográfico armónico y limita brillo máximo para JAMÁS borrarse en blanco al inclinar!
           vec3 tinted = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.76 + holoHue * 0.48, uHoloAmt * (0.28 + sweepT * 0.42));
           gl_FragColor.rgb = min(tinted, vec3(0.90));
           #include <dithering_fragment>`
        );
    };
    mat.customProgramCacheKey = () => 'mvp-holo-text-v2';
    return mat;
  }

  create3DTextMaterial(finish, customHex, pal, accentOverride, isLevel = false, useClipping = false) {
    const primary = new THREE.Color(accentOverride || pal.c1);
    const custom = new THREE.Color(customHex || '#ffffff');
    const clipOpts = useClipping ? { clippingPlanes: this.clipPlanes } : {};

    // clearcoat = 0 + envMapIntensity bajo evita que al mirar hacia arriba refleje el techo blanco y borre el nombre!
    let mat;
    if (finish === 'gold') {
      mat = new THREE.MeshPhysicalMaterial({
        ...clipOpts,
        color: 0xf7c948,
        emissive: 0x5c3600,
        emissiveIntensity: 0.14,
        metalness: 0.52,
        roughness: 0.42,
        clearcoat: 0.0,
        envMapIntensity: 0.28,
        iridescence: 0.40,
        iridescenceThicknessRange: [180, 620]
      });
    } else if (finish === 'chrome') {
      mat = new THREE.MeshPhysicalMaterial({
        ...clipOpts,
        color: 0xdbe6f5,
        emissive: 0x1e3a5f,
        emissiveIntensity: 0.12,
        metalness: 0.55,
        roughness: 0.40,
        clearcoat: 0.0,
        envMapIntensity: 0.30,
        iridescence: 0.50,
        iridescenceThicknessRange: [180, 700]
      });
    } else if (finish === 'holo') {
      mat = new THREE.MeshPhysicalMaterial({
        ...clipOpts,
        color: custom.clone().multiplyScalar(0.88),
        emissive: primary,
        emissiveIntensity: 0.14,
        metalness: 0.46,
        roughness: 0.42,
        clearcoat: 0.0,
        envMapIntensity: 0.26,
        iridescence: 1.0,
        iridescenceIOR: 1.48,
        iridescenceThicknessRange: [140, 820]
      });
    } else if (finish === 'neon') {
      mat = new THREE.MeshPhysicalMaterial({
        ...clipOpts,
        color: custom,
        emissive: custom,
        emissiveIntensity: 0.50,
        metalness: 0.18,
        roughness: 0.38,
        clearcoat: 0.0,
        envMapIntensity: 0.18
      });
    } else if (finish === 'custom') {
      mat = new THREE.MeshPhysicalMaterial({
        ...clipOpts,
        color: custom.clone().multiplyScalar(0.90),
        emissive: custom,
        emissiveIntensity: 0.12,
        metalness: 0.38,
        roughness: 0.46,
        clearcoat: 0.0,
        envMapIntensity: 0.22,
        iridescence: 0.55,
        iridescenceThicknessRange: [160, 720]
      });
    } else if (pal.mode >= 5) {
      mat = new THREE.MeshPhysicalMaterial({
        ...clipOpts,
        color: isLevel ? 0xe8f1fc : custom.clone().multiplyScalar(0.88),
        emissive: primary,
        emissiveIntensity: 0.12,
        metalness: 0.44,
        roughness: 0.44,
        clearcoat: 0.0,
        envMapIntensity: 0.24,
        iridescence: 0.95,
        iridescenceIOR: 1.46,
        iridescenceThicknessRange: [160, 820]
      });
    } else if (pal.mode === 2) {
      mat = new THREE.MeshPhysicalMaterial({
        ...clipOpts,
        color: isLevel ? 0xf5cb5c : custom.clone().multiplyScalar(0.90),
        emissive: 0x6b3f00,
        emissiveIntensity: 0.14,
        metalness: 0.50,
        roughness: 0.42,
        clearcoat: 0.0,
        envMapIntensity: 0.26,
        iridescence: 0.40,
        iridescenceThicknessRange: [180, 620]
      });
    } else {
      mat = new THREE.MeshPhysicalMaterial({
        ...clipOpts,
        color: isLevel ? new THREE.Color(pal.metal).multiplyScalar(0.90) : custom.clone().multiplyScalar(0.90),
        emissive: primary,
        emissiveIntensity: 0.11,
        metalness: 0.42,
        roughness: 0.45,
        clearcoat: 0.0,
        envMapIntensity: 0.24,
        iridescence: pal.mode >= 3 ? 0.65 : 0.30,
        iridescenceThicknessRange: [180, 680]
      });
    }

    return this.applyHoloTextShader(mat);
  }

  buildFallbackAvatarTexture(initial, pal, accentOverride) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(104, 88, 12, 128, 128, 128);
    g.addColorStop(0, '#1e2842');
    g.addColorStop(0.62, '#0a0e1b');
    g.addColorStop(1, '#04060c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    // Aro interior grabado fino (sin halo blanco quemado)
    ctx.strokeStyle = accentOverride || pal.c1;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.stroke();

    // Letra inicial metálica esculpida (degradado plata/oro con sombra oscura -> NUNCA se quema en blanco!)
    ctx.globalAlpha = 1;
    const textGrad = ctx.createLinearGradient(0, 62, 0, 194);
    textGrad.addColorStop(0, '#e2e8f0');
    textGrad.addColorStop(0.48, '#cbd5e1');
    textGrad.addColorStop(1, '#7c8aa5');

    ctx.font = '900 122px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = textGrad;
    ctx.fillText(initial, 128, 134);

    // Contorno fino metálico para máxima nitidez
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.strokeText(initial, 128, 134);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  clearDynamicLayer() {
    while (this.dynamicLayer.children.length > 0) {
      const obj = this.dynamicLayer.children.pop();
      obj.traverse((ch) => {
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) {
          const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
          for (const m of mats) {
            if (m.map && m.map.userData?.disposeOnClear) {
              m.map.dispose();
            }
            m.dispose();
          }
        }
      });
    }
    this.avatarGroup = null;
    this.nameGroup = null;
    this.levelGroup = null;
  }

  splitGraphemes(str) {
    const s = String(str || '');
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      if (!this._graphemeSegmenter) {
        this._graphemeSegmenter = new Intl.Segmenter('es', { granularity: 'grapheme' });
      }
      return Array.from(this._graphemeSegmenter.segment(s), (seg) => seg.segment);
    }
    return Array.from(s);
  }

  cleanDisplayString(raw, maxGraphemes = 30) {
    // Limpiar caracteres invisibles basura (ZWSP, BOM, combinador vacío) preservando ZWJ dentro de emojis compuestos
    const cleaned = String(raw || '')
      .replace(/[\u200B\u200C\uFEFF\u2060\u034F\u061C\u115F\u1160\u3164]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const g = this.splitGraphemes(cleaned);
    return g.slice(0, maxGraphemes).join('');
  }

  isEmojiGrapheme(g) {
    if (!g) return false;
    try {
      return /\p{Extended_Pictographic}/u.test(g);
    } catch {
      return /[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(g);
    }
  }

  fontHasAllGlyphs(font, str) {
    const glyphs = font?.data?.glyphs;
    if (!glyphs) return false;
    for (const ch of Array.from(String(str || ''))) {
      if (/\s/.test(ch)) continue;
      try {
        if (/\p{M}|\p{Extended_Pictographic}/u.test(ch)) return false;
      } catch {
        if (ch.codePointAt(0) > 0x024F) return false;
      }
      if (ch === '\uFE0E' || ch === '\uFE0F' || ch === '\u200D') return false;
      if (!Object.prototype.hasOwnProperty.call(glyphs, ch)) return false;
    }
    return true;
  }

  resolveCssFontFamily(fontKey) {
    const k = String(fontKey || 'Cinzel').replace(/\s+/g, '');
    if (k === 'Orbitron') return 'Orbitron';
    if (k === 'BebasNeue') return 'Bebas Neue';
    if (k === 'Montserrat') return 'Montserrat';
    if (k === 'PlayfairDisplay') return 'Playfair Display';
    return 'Cinzel';
  }

  /**
   * Renderizador 3D extruido multicapa para nombres/subtítulos con Emojis a color (🍁🦈🐉💜🦋⚡)
   * y caracteres Unicode especiales de TikTok (C̶a̶m̶a̶r̶o̶n̶, Ҝ卂尺iTㄖㄥ, japonés, coreano, cirílico, símbolos).
   * Garantiza 0 símbolos "?" y respeta los planos de rotoscopia 3D del nameplate!
   */
  createRich3DTextGroup(lines, {
    fontFamily = 'Cinzel',
    textFinish = 'auto',
    baseColor = '#ffffff',
    pal,
    accentSource,
    safeW,
    targetH,
    depth = 0.042,
    isSubtitle = false
  }) {
    const cleanLines = (Array.isArray(lines) ? lines : [String(lines || '')]).filter(Boolean);
    if (cleanLines.length === 0) return new THREE.Group();

    const cssFont = this.resolveCssFontFamily(fontFamily);
    const fontStack = `'${cssFont}', 'Montserrat', 'Segoe UI', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', 'Hiragino Sans', 'Meiryo', sans-serif`;
    const basePx = isSubtitle ? 112 : (cleanLines.length > 1 ? 148 : 184);
    const lineGapPx = Math.round(basePx * 0.14);
    const padX = 28;
    const padY = 24;

    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    mctx.font = `900 ${basePx}px ${fontStack}`;

    const lineWidths = cleanLines.map((ln) => Math.max(40, Math.ceil(mctx.measureText(ln).width)));
    const contentW = Math.max(...lineWidths);
    const contentH = cleanLines.length * basePx + (cleanLines.length - 1) * lineGapPx;

    const cw = Math.min(2048, Math.max(256, contentW + padX * 2));
    const ch = Math.min(1024, Math.max(160, contentH + padY * 2));

    const drawScale = contentW + padX * 2 > cw ? (cw - padX * 2) / contentW : 1.0;
    const finalPx = Math.max(44, Math.round(basePx * drawScale));
    const finalGap = Math.round(finalPx * 0.14);
    const totalDrawH = cleanLines.length * finalPx + (cleanLines.length - 1) * finalGap;

    const makeCanvas = () => {
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      return c;
    };

    const frontCanvas = makeCanvas();
    const fctx = frontCanvas.getContext('2d');
    const sideCanvas = makeCanvas();
    const sctx = sideCanvas.getContext('2d');

    const drawStyledLines = (ctx, isSideLayer) => {
      ctx.clearRect(0, 0, cw, ch);
      ctx.font = `900 ${finalPx}px ${fontStack}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      const startY = (ch - totalDrawH) * 0.5 + finalPx * 0.5;
      for (let li = 0; li < cleanLines.length; li++) {
        const line = cleanLines[li];
        const y = startY + li * (finalPx + finalGap);
        const graphemes = this.splitGraphemes(line);
        const totalLineW = ctx.measureText(line).width;
        let curX = (cw - totalLineW) * 0.5;

        // Gradiente metálico / holográfico para las letras frontales (o metal oscuro para los lados extruidos 3D)
        let fillStyle;
        if (isSideLayer) {
          fillStyle = isSubtitle ? '#1e293b' : '#263248';
        } else if (isSubtitle) {
          const g = ctx.createLinearGradient(0, y - finalPx * 0.55, 0, y + finalPx * 0.55);
          g.addColorStop(0, '#f8fafc');
          g.addColorStop(0.55, '#cbd5e1');
          g.addColorStop(1, accentSource || pal?.c1 || '#67e8f9');
          fillStyle = g;
        } else if (textFinish === 'gold') {
          const g = ctx.createLinearGradient(0, y - finalPx * 0.55, 0, y + finalPx * 0.55);
          g.addColorStop(0, '#fff7cc');
          g.addColorStop(0.35, '#facc15');
          g.addColorStop(0.75, '#d97706');
          g.addColorStop(1, '#fef08a');
          fillStyle = g;
        } else if (textFinish === 'holo') {
          const g = ctx.createLinearGradient(curX, y - finalPx * 0.4, curX + totalLineW, y + finalPx * 0.4);
          g.addColorStop(0, '#a5f3fc');
          g.addColorStop(0.35, '#f5d0fe');
          g.addColorStop(0.68, '#fef08a');
          g.addColorStop(1, '#67e8f9');
          fillStyle = g;
        } else if (textFinish === 'custom') {
          fillStyle = baseColor || '#ffffff';
        } else {
          // 'auto' o 'chrome': metal cepillado luminoso con acento del nivel
          const g = ctx.createLinearGradient(0, y - finalPx * 0.55, 0, y + finalPx * 0.55);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.45, '#e2e8f0');
          g.addColorStop(0.82, pal?.metal || '#cbd5e1');
          g.addColorStop(1, '#94a3b8');
          fillStyle = g;
        }

        // Borde biselado oscuro para máximo contraste en cámara
        if (!isSideLayer) {
          ctx.lineJoin = 'round';
          ctx.lineWidth = Math.max(4, finalPx * 0.08);
          ctx.strokeStyle = 'rgba(5, 8, 20, 0.88)';
          ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
          ctx.shadowBlur = Math.max(6, finalPx * 0.12);
          ctx.shadowOffsetY = Math.max(2, finalPx * 0.04);
        }

        for (const g of graphemes) {
          const gw = ctx.measureText(g).width;
          const isEmoji = this.isEmojiGrapheme(g);

          if (isSideLayer) {
            // En capas de extrusión trasera: solo dibujar volumen oscuro detrás de letras (los emojis llevan silueta suave)
            if (!isEmoji) {
              ctx.fillStyle = fillStyle;
              ctx.fillText(g, curX, y);
            }
          } else if (isEmoji) {
            // EMOJIS SIEMPRE A COLOR REAL (sin teñirlos ni convertirlos en ?)
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
            ctx.shadowBlur = Math.max(8, finalPx * 0.14);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(g, curX, y);
            ctx.restore();
          } else {
            ctx.strokeText(g, curX, y);
            ctx.fillStyle = fillStyle;
            ctx.fillText(g, curX, y);
          }
          curX += gw;
        }
      }
    };

    drawStyledLines(fctx, false);
    drawStyledLines(sctx, true);

    // Recorte exacto al píxel (elimina márgenes transparentes desperdiciados -> letras ~50% MÁS GRANDES y legibles en directo!)
    const trimCanvasPair = (cFront, cSide) => {
      const ctx = cFront.getContext('2d');
      const img = ctx.getImageData(0, 0, cFront.width, cFront.height);
      const d = img.data;
      const W = cFront.width;
      const H = cFront.height;
      let minX = W;
      let minY = H;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < H; y += 2) {
        for (let x = 0; x < W; x += 2) {
          if (d[(y * W + x) * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) return { f: cFront, s: cSide, w: W, h: H };
      const margin = 8;
      const sx = Math.max(0, minX - margin);
      const sy = Math.max(0, minY - margin);
      const sw = Math.min(W - sx, (maxX - minX) + margin * 2 + 2);
      const sh = Math.min(H - sy, (maxY - minY) + margin * 2 + 2);
      const cf = document.createElement('canvas');
      cf.width = sw;
      cf.height = sh;
      cf.getContext('2d').drawImage(cFront, sx, sy, sw, sh, 0, 0, sw, sh);
      const cs = document.createElement('canvas');
      cs.width = sw;
      cs.height = sh;
      cs.getContext('2d').drawImage(cSide, sx, sy, sw, sh, 0, 0, sw, sh);
      return { f: cf, s: cs, w: sw, h: sh };
    };

    const trimmed = trimCanvasPair(frontCanvas, sideCanvas);

    const frontTex = new THREE.CanvasTexture(trimmed.f);
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.anisotropy = 8;
    frontTex.userData = { disposeOnClear: true };

    const sideTex = new THREE.CanvasTexture(trimmed.s);
    sideTex.colorSpace = THREE.SRGBColorSpace;
    sideTex.anisotropy = 4;
    sideTex.userData = { disposeOnClear: true };

    // Escala exacta llenando todo el ancho/alto útil del nameplate (súper legible en cámara!)
    const aspect = trimmed.w / Math.max(1, trimmed.h);
    let worldW = safeW * 1.06;
    let worldH = worldW / aspect;
    if (worldH > targetH * 1.15) {
      worldH = targetH * 1.15;
      worldW = worldH * aspect;
    }

    const group = new THREE.Group();
    const planeGeo = new THREE.PlaneGeometry(worldW, worldH);

    // 6 capas traseras de extrusión metálica 3D real (profundidad z = 0 .. depth * 0.85)
    const sideMat = new THREE.MeshStandardMaterial({
      map: sideTex,
      transparent: true,
      alphaTest: 0.08,
      metalness: 0.45,
      roughness: 0.55,
      clippingPlanes: this.clipPlanes,
      depthWrite: false
    });
    const layers = isSubtitle ? 3 : 6;
    for (let i = 0; i < layers; i++) {
      const m = new THREE.Mesh(planeGeo, sideMat);
      m.position.z = (depth * 0.82 * i) / Math.max(1, layers);
      m.renderOrder = 6;
      group.add(m);
    }

    // Capa frontal nítida con reflejo metálico y emojis en color real 100% fiel
    const frontMat = new THREE.MeshBasicMaterial({
      map: frontTex,
      transparent: true,
      alphaTest: 0.04,
      clippingPlanes: this.clipPlanes,
      toneMapped: false
    });
    const frontMesh = new THREE.Mesh(planeGeo, frontMat);
    frontMesh.position.z = depth;
    frontMesh.renderOrder = 7;
    group.add(frontMesh);

    return group;
  }

  updateRotoscopeClipPlanes() {
    if (!this.activeNameplateBounds) return;
    const { x3d, y3d, halfW, halfH } = this.activeNameplateBounds;
    const nmOffX = this.nameGroup ? this.nameGroup.position.x : 0;
    const nmOffY = this.nameGroup ? this.nameGroup.position.y : 0;
    const m = this.plaquePivot.matrixWorld;

    const pLeft = new THREE.Plane(new THREE.Vector3(1, 0, 0), -(x3d + nmOffX - halfW));
    const pRight = new THREE.Plane(new THREE.Vector3(-1, 0, 0), x3d + nmOffX + halfW);
    const pBottom = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y3d + nmOffY - halfH));
    const pTop = new THREE.Plane(new THREE.Vector3(0, -1, 0), y3d + nmOffY + halfH);

    this.clipPlanes[0].copy(pLeft).applyMatrix4(m);
    this.clipPlanes[1].copy(pRight).applyMatrix4(m);
    this.clipPlanes[2].copy(pBottom).applyMatrix4(m);
    this.clipPlanes[3].copy(pTop).applyMatrix4(m);
  }

  async updatePlaque({ person, config, isLevelUp = false }) {
    if (this.podiumMode) {
      this.podiumMode = false;
      this.podiumAnim.active = false;
      this.podiumGroup.visible = false;
      this.modelContainer.visible = true;
      this.dynamicLayer.visible = true;
      this.orbitShardsGroup.visible = true;
      this.clearPodiumDynamicNodes();
    }
    this.currentRenderState = { person, config, isLevelUp };
    const request = (this.plaqueRequest = (this.plaqueRequest || 0) + 1);
    const collection = config.activeCollection === 'capsules' ? 'capsules' : 'plaques';
    const collectionChanged = this.activeCollection !== collection;
    this.activeCollection = collection;

    const level = Math.max(1, Math.min(50, Number(person.level) || 1));
    const pIdx = levelToPlaqueIndex(level);
    let plaqueMeta;
    let pal;

    if (collection === 'capsules') {
      const cMeta = await this.ensureCapsuleMetadata();
      plaqueMeta = cMeta.capsules.find((c) => c.index === pIdx) || cMeta.capsules[cMeta.capsules.length - 1];
      pal = CAPSULE_VFX_PALETTES[pIdx] || CAPSULE_VFX_PALETTES[6];
      this.capsuleState = {
        tierIndex: pIdx,
        partAnim: config.capsulePartAnim !== false,
        animatedTex: config.capsuleAnimatedTex !== false,
        scanner: config.capsuleScanner !== false,
        neonColor: config.capsuleNeonColor || '',
        backHolo: Number(config.capsuleBackHolo ?? 1.0),
        autoFlip: config.capsuleAutoFlip !== false
      };
    } else {
      const meta = await this.ensureMetadata();
      plaqueMeta = meta.plaques.find((p) => p.index === pIdx) || meta.plaques[meta.plaques.length - 1];
      pal = TIER_VFX_PALETTES[pIdx] || TIER_VFX_PALETTES[6];
      this.manualBackFlip = false;
    }

    this.vfxIntensity = Number(config.vfxIntensity ?? 1.0);
    this.baseBloom = pal.bloom * this.vfxIntensity;

    const accentSource = collection === 'capsules'
      ? (config.capsuleNeonColor || config.accentOverride || pal.c1)
      : (config.accentOverride || pal.c1);
    const c1 = new THREE.Color(accentSource);
    const c2 = new THREE.Color(pal.c2);
    const c3 = new THREE.Color(pal.c3);

    this.rimLeft.color.copy(c1);
    this.rimRight.color.copy(c2);

    this.auraUniforms.uMode.value = pal.mode;
    this.auraUniforms.uIntensity.value = this.technoMode ? 0.16 : (config.showParticles ? this.vfxIntensity : 0.25);
    this.auraUniforms.uColor1.value.copy(c1);
    this.auraUniforms.uColor2.value.copy(c2);
    this.auraUniforms.uColor3.value.copy(c3);

    const smokeOn = config.showSmoke !== false;
    if (this.smokeBackMesh) this.smokeBackMesh.visible = smokeOn;
    if (this.smokeFrontMesh) this.smokeFrontMesh.visible = smokeOn;
    this.smokeUniforms.uIntensity.value = smokeOn ? (this.technoMode ? 0.32 : this.vfxIntensity) : 0.0;
    this.smokeUniforms.uColor1.value.copy(c1);
    this.smokeUniforms.uColor2.value.copy(c2);
    this.smokeUniforms.uColor3.value.copy(c3);
    if (config.smokeColor) {
      this.smokeUniforms.uCustomColor.value.set(config.smokeColor);
      this.smokeUniforms.uUseCustom.value = 1.0;
    } else {
      this.smokeUniforms.uUseCustom.value = 0.0;
    }

    this.ambientUniforms.uMode.value = pal.mode;
    this.ambientUniforms.uIntensity.value = config.showParticles ? this.vfxIntensity : 0.0;
    this.ambientUniforms.uColor1.value.copy(c1);
    this.ambientUniforms.uColor2.value.copy(c2);
    this.ambientUniforms.uColor3.value.copy(c3);

    // Sincronizar brillo holográfico de las letras 3D con los colores del fondo/tier
    this.textHoloUniforms.uColor1.value.copy(c1);
    this.textHoloUniforms.uColor2.value.copy(c2);
    this.textHoloUniforms.uColor3.value.copy(c3);
    this.textHoloUniforms.uHoloAmount.value = config.showHoloFoil
      ? (config.textFinish === 'holo' ? 0.68 : 0.25 + pal.mode * 0.065)
      : 0.08;
    this.textHoloUniforms.uRainbow.value = pal.mode >= 5 || config.textFinish === 'holo' ? 0.85 : 0.35;

    for (const fl of [this.flareTL, this.flareTR, this.flareBR]) {
      fl.userData.uniforms.uColor1.value.copy(c1);
      fl.userData.uniforms.uColor2.value.copy(pal.mode >= 5 ? new THREE.Color('#ffd166') : c3);
    }

    const modelKey = `${collection}:${pIdx}`;
    if (this.currentPlaqueIndex !== modelKey) {
      // La placa anterior se queda en pantalla hasta que la nueva está lista; si mientras tanto se pidió otra, gana la última
      const loadedModel = await (collection === 'capsules' ? this.loadCapsuleModel(plaqueMeta) : this.loadPlaqueModel(plaqueMeta));
      if (request !== this.plaqueRequest) return;
      this.currentPlaqueIndex = modelKey;
      while (this.modelContainer.children.length > 0) {
        this.modelContainer.remove(this.modelContainer.children[0]);
      }
      if (collection === 'capsules') {
        this.modelContainer.add(loadedModel.group);
        this.activeCapsuleEntry = loadedModel;
        this.activeHoloMat = null;
        this.rebuildOrbitShards(pal, accentSource);
        if (this.capsuleState.partAnim && (collectionChanged || isLevelUp)) {
          this.triggerCapsuleAssembly(1.75);
        }
      } else {
        this.modelContainer.add(loadedModel.group);
        this.activeHoloMat = loadedModel.holoMat;
        this.activeCapsuleEntry = null;
        this.rebuildOrbitShards(pal, config.accentOverride);
      }
    }

    if (collection === 'capsules' && this.activeCapsuleEntry) {
      const eMat = this.activeCapsuleEntry.energyMat;
      const bMat = this.activeCapsuleEntry.backHoloMat;
      if (eMat) {
        eMat.uniforms.uMode.value = pal.mode;
        eMat.uniforms.uStrength.value = this.capsuleState.animatedTex ? (0.85 + this.vfxIntensity * 0.25) : 0.0;
        eMat.uniforms.uScanner.value = this.capsuleState.scanner ? 1.0 : 0.0;
        eMat.uniforms.uColor1.value.copy(new THREE.Color(pal.c1));
        eMat.uniforms.uColor2.value.copy(c2);
        eMat.uniforms.uColor3.value.copy(c3);
        if (this.capsuleState.neonColor) {
          eMat.uniforms.uNeonColor.value.set(this.capsuleState.neonColor);
          eMat.uniforms.uUseCustomNeon.value = 1.0;
        } else {
          eMat.uniforms.uUseCustomNeon.value = 0.0;
        }
      }
      for (const accMat of this.activeCapsuleEntry.accentMats || []) {
        accMat.uniforms.uMode.value = pal.mode;
        accMat.uniforms.uStrength.value = this.capsuleState.animatedTex ? (0.85 + this.vfxIntensity * 0.25) : 0.0;
        accMat.uniforms.uColor1.value.copy(new THREE.Color(pal.c1));
        accMat.uniforms.uColor2.value.copy(c2);
        accMat.uniforms.uColor3.value.copy(c3);
        if (this.capsuleState.neonColor) {
          accMat.uniforms.uNeonColor.value.set(this.capsuleState.neonColor);
          accMat.uniforms.uUseCustomNeon.value = 1.0;
        } else {
          accMat.uniforms.uUseCustomNeon.value = 0.0;
        }
      }
      if (bMat) {
        bMat.uniforms.uMode.value = pal.mode;
        bMat.uniforms.uStrength.value = this.capsuleState.backHolo * (config.showHoloFoil === false ? 0.25 : 1.0);
        bMat.uniforms.uColor1.value.copy(c1);
        bMat.uniforms.uColor2.value.copy(c2);
        bMat.uniforms.uColor3.value.copy(c3);
      }
    } else if (this.activeHoloMat) {
      this.activeHoloMat.uniforms.uStrength.value = config.showHoloFoil ? pal.holo * this.vfxIntensity : 0.0;
      this.activeHoloMat.uniforms.uColor1.value.copy(c1);
      this.activeHoloMat.uniforms.uColor2.value.copy(c2);
      this.activeHoloMat.uniforms.uColor3.value.copy(c3);
      this.activeHoloMat.uniforms.uRainbow.value = pal.mode >= 5 ? 1.0 : pal.mode >= 4 ? 0.65 : pal.mode >= 3 ? 0.35 : 0.12;
    }

    const s = Number(config.plaqueScale ?? 1.0);
    this.plaquePivot.scale.set(s, s, s);
    this.activePlaqueW = plaqueMeta.worldWidth || 4.4;
    this.activePlaqueH = plaqueMeta.worldHeight || 4.6;
    this.updateCameraFit();

    // =========================================================================
    // AVATAR + LETRAS 3D EXTRUIDAS + ROTOSCOPIA EXACTA EN LAS CAVIDADES DEL GLB
    // =========================================================================
    this.clearDynamicLayer();
    this.avatarGroup = new THREE.Group();
    this.nameGroup = new THREE.Group();
    this.levelGroup = new THREE.Group();
    this.dynamicLayer.add(this.avatarGroup, this.nameGroup, this.levelGroup);

    const font = await this.loadFont(config.fontFamily || 'Cinzel');
    const sockets = plaqueMeta.sockets;
    const relief = plaqueMeta.reliefDepth || 0.22;
    const isCapsule = collection === 'capsules';

    // 1. AVATAR 3D EMPOTRADO DENTRO DEL ANILLO ESCULPIDO DE BLENDER
    if (config.showAvatar) {
      const av = sockets.avatar;
      const avRadius = av.radius3d * (isCapsule ? 0.96 : 0.94);
      const firstG = this.splitGraphemes((person.nickname || person.username || 'M').trim())[0] || 'M';
      const initial = this.isEmojiGrapheme(firstG) ? firstG : firstG.toUpperCase();
      let avTex = this.buildFallbackAvatarTexture(initial, pal, accentSource);
      let isRealPhoto = false;

      if (person.avatarUrl) {
        try {
          if (this.avatarTexCache.has(person.avatarUrl)) {
            avTex = this.avatarTexCache.get(person.avatarUrl);
            isRealPhoto = true;
          } else {
            const loadedTex = await this.texLoader.loadAsync(person.avatarUrl);
            loadedTex.colorSpace = THREE.SRGBColorSpace;
            this.avatarTexCache.set(person.avatarUrl, loadedTex);
            avTex = loadedTex;
            isRealPhoto = true;
          }
        } catch { /* fallback inicial */ }
      }

      const avGeo = new THREE.CircleGeometry(avRadius, 64);
      const avMat = new THREE.MeshStandardMaterial({
        map: avTex,
        color: isRealPhoto ? 0xffffff : 0xe6edf7,
        metalness: 0.03,
        roughness: 0.80,
        envMapIntensity: 0.06
      });
      const avMesh = new THREE.Mesh(avGeo, avMat);
      // Empotrado nítido dentro del aro circular de la placa/cápsula (detrás del bisel giratorio 3D y delante del cristal!)
      avMesh.position.set(av.x3d, av.y3d, isCapsule ? 0.050 : relief * 0.28);
      avMesh.renderOrder = 4;
      this.avatarGroup.add(avMesh);
    }

    // 2. NOMBRE EN LETRAS 3D EXTRUIDAS CON SOPORTE TOTAL DE EMOJIS A COLOR + UNICODE TIKTOK (0 SÍMBOLOS "?")
    const nm = sockets.nameplate;
    const rawOriginal = this.cleanDisplayString(person.nickname || person.username || 'MVP FAN', 30) || 'MVP FAN';
    const rawUpper = rawOriginal.toUpperCase();
    const canUseGeoName = this.fontHasAllGlyphs(font, rawUpper);
    const rawName = canUseGeoName ? rawUpper : rawOriginal;
    const textDepth = Math.max(0.015, Math.min(0.095, Number(config.textDepth ?? 0.042)));
    const userTextScale = Number(config.textScale ?? 1.0);
    const showHandle = Boolean(person.subtitle || (config.showHandle && person.username));
    const nameZ = isCapsule ? 0.125 : relief * 0.25;

    this.activeNameplateBounds = {
      x3d: nm.x3d,
      y3d: nm.y3d,
      halfW: nm.width3d * 0.48,
      halfH: nm.height3d * 0.48
    };

    const nameMat = this.create3DTextMaterial(
      config.textFinish || 'auto',
      config.nameColor || '#ffffff',
      pal,
      accentSource,
      false,
      true
    );

    // Ancho seguro dentro del hexágono/nameplate biselado
    const safeW = nm.width3d * (isCapsule ? 0.82 : 0.78);
    const maxH = nm.height3d * 0.86;

    const buildTextMetrics = (str) => {
      const geo = new TextGeometry(str, {
        font,
        size: 0.30,
        depth: textDepth,
        curveSegments: 8,
        bevelEnabled: true,
        bevelThickness: Math.min(0.011, textDepth * 0.32),
        bevelSize: 0.0042,
        bevelSegments: 4
      });
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const gw = Math.max(0.01, bb.max.x - bb.min.x);
      const gh = Math.max(0.01, bb.max.y - bb.min.y);
      geo.translate(-(bb.min.x + gw * 0.5), -(bb.min.y + gh * 0.5), 0);
      return { geo, gw, gh };
    };

    // Buscar división óptima en 2 líneas respetando grapheme clusters (sin cortar emojis ni combinadores!)
    const splitTwoLines = (text) => {
      const gList = this.splitGraphemes(text);
      if (gList.length < 13) return null;
      const words = text.split(/\s+/).filter(Boolean);
      if (words.length >= 2) {
        let best = null;
        let bestScore = Infinity;
        for (let i = 1; i < words.length; i++) {
          const l1 = words.slice(0, i).join(' ');
          const l2 = words.slice(i).join(' ');
          const l1Len = this.splitGraphemes(l1).length;
          const l2Len = this.splitGraphemes(l2).length;
          const score = Math.max(l1Len, l2Len) + Math.abs(l1Len - l2Len) * 0.35;
          if (score < bestScore) {
            bestScore = score;
            best = [l1, l2];
          }
        }
        return best;
      }
      const sepParts = text.split(/([_.\-])/).filter(Boolean);
      if (sepParts.length >= 3) {
        let best = null;
        let bestScore = Infinity;
        for (let i = 1; i < sepParts.length; i++) {
          const l1 = sepParts.slice(0, i).join('');
          const l2 = sepParts.slice(i).join('');
          if (!l1 || !l2) continue;
          const l1Len = this.splitGraphemes(l1).length;
          const l2Len = this.splitGraphemes(l2).length;
          const score = Math.max(l1Len, l2Len) + Math.abs(l1Len - l2Len) * 0.35;
          if (score < bestScore) {
            bestScore = score;
            best = [l1, l2];
          }
        }
        if (best) return best;
      }
      if (gList.length >= 18) {
        const mid = Math.ceil(gList.length / 2);
        return [gList.slice(0, mid).join(''), gList.slice(mid).join('')];
      }
      return null;
    };

    let usedTwoLines = false;
    if (!canUseGeoName) {
      // MODO 3D HÍBRIDO CON EMOJIS A COLOR + UNICODE TIKTOK (tamaño grande, recorte exacto al píxel!)
      const gCount = this.splitGraphemes(rawName).length;
      const pair = gCount >= 12 ? splitTwoLines(rawName) : null;
      const linesToDraw = pair || [rawName];
      usedTwoLines = linesToDraw.length > 1;
      const richTargetH = showHandle
        ? maxH * (usedTwoLines ? 0.68 : 0.62)
        : maxH * (usedTwoLines ? 0.86 : 0.78);
      const richGroup = this.createRich3DTextGroup(linesToDraw, {
        fontFamily: config.fontFamily || 'Cinzel',
        textFinish: config.textFinish || 'auto',
        baseColor: config.nameColor || '#ffffff',
        pal,
        accentSource,
        safeW: safeW * Math.min(1.12, 1.02 + (userTextScale - 1.0) * 0.35),
        targetH: richTargetH * Math.min(1.18, Math.max(0.85, userTextScale)),
        depth: textDepth,
        isSubtitle: false
      });
      const nameOffsetY = showHandle ? nm.height3d * (usedTwoLines ? 0.11 : 0.14) : 0;
      richGroup.position.set(nm.x3d, nm.y3d + nameOffsetY, nameZ);
      this.nameGroup.add(richGroup);
    } else {
      const single = buildTextMetrics(rawName);
      const singleTargetH = showHandle ? maxH * 0.50 : maxH * 0.64;
      const fit1 = Math.min(safeW / single.gw, singleTargetH / single.gh);

      const candidatePair = splitTwoLines(rawName);
      if (candidatePair) {
        const m1 = buildTextMetrics(candidatePair[0]);
        const m2 = buildTextMetrics(candidatePair[1]);
        const pairMaxW = Math.max(m1.gw, m2.gw);
        const lineGap = Math.max(m1.gh, m2.gh) * 0.26;
        const pairTotalH = m1.gh + m2.gh + lineGap;
        const twoTargetH = showHandle ? maxH * 0.64 : maxH * 0.80;
        const fit2 = Math.min((safeW * 0.96) / pairMaxW, twoTargetH / pairTotalH);

        if (fit2 > fit1 * 1.14) {
          usedTwoLines = true;
          single.geo.dispose();
          const finalScale = Math.min((safeW * 0.96) / pairMaxW, (twoTargetH * 1.08) / pairTotalH, fit2 * userTextScale);
          const centerY = nm.y3d + (showHandle ? nm.height3d * 0.11 : 0);
          const halfShift = ((m1.gh + m2.gh) * 0.25 + lineGap * 0.5) * finalScale;

          const mesh1 = new THREE.Mesh(m1.geo, nameMat);
          mesh1.scale.set(finalScale, finalScale, finalScale);
          mesh1.position.set(nm.x3d, centerY + halfShift, nameZ);
          this.nameGroup.add(mesh1);

          const mesh2 = new THREE.Mesh(m2.geo, nameMat);
          mesh2.scale.set(finalScale, finalScale, finalScale);
          mesh2.position.set(nm.x3d, centerY - halfShift, nameZ);
          this.nameGroup.add(mesh2);
        } else {
          m1.geo.dispose();
          m2.geo.dispose();
        }
      }

      if (!usedTwoLines) {
        const finalScale = Math.min(safeW / single.gw, (singleTargetH * 1.15) / single.gh, fit1 * userTextScale);
        const nameMesh = new THREE.Mesh(single.geo, nameMat);
        nameMesh.scale.set(finalScale, finalScale, finalScale);
        const nameOffsetY = showHandle ? nm.height3d * 0.14 : 0;
        nameMesh.position.set(nm.x3d, nm.y3d + nameOffsetY, nameZ);
        this.nameGroup.add(nameMesh);
      }
    }

    if (showHandle) {
      const handleStr = person.subtitle
        ? this.cleanDisplayString(person.subtitle, 28)
        : `@${this.cleanDisplayString(String(person.username || '').replace(/^@/, ''), 28)}`;
      const hSafeW = nm.width3d * 0.68;
      const hMaxH = maxH * (usedTwoLines ? 0.19 : 0.23);

      if (!this.fontHasAllGlyphs(font, handleStr)) {
        // Subtítulo con emojis (ej. ⚡ MODO TECNO · RAVE ⚡) -> renderizado 3D a color sin "?"!
        const subGroup = this.createRich3DTextGroup([handleStr], {
          fontFamily: config.fontFamily || 'Cinzel',
          textFinish: 'chrome',
          baseColor: '#cbd5e1',
          pal,
          accentSource,
          safeW: hSafeW,
          targetH: hMaxH * 1.15,
          depth: Math.max(0.012, textDepth * 0.45),
          isSubtitle: true
        });
        subGroup.position.set(nm.x3d, nm.y3d - nm.height3d * (usedTwoLines ? 0.32 : 0.26), nameZ);
        this.nameGroup.add(subGroup);
      } else {
        const hGeo = new TextGeometry(handleStr, {
          font,
          size: 0.12,
          depth: Math.max(0.012, textDepth * 0.45),
          curveSegments: 5,
          bevelEnabled: true,
          bevelThickness: 0.004,
          bevelSize: 0.002,
          bevelSegments: 2
        });
        hGeo.computeBoundingBox();
        const hbb = hGeo.boundingBox;
        const hgw = Math.max(0.01, hbb.max.x - hbb.min.x);
        const hgh = Math.max(0.01, hbb.max.y - hbb.min.y);
        hGeo.translate(-(hbb.min.x + hgw * 0.5), -(hbb.min.y + hgh * 0.5), 0);

        const hFit = Math.min((nm.width3d * 0.64) / hgw, (maxH * (usedTwoLines ? 0.17 : 0.21)) / hgh);
        const hMat = this.applyHoloTextShader(
          new THREE.MeshPhysicalMaterial({
            clippingPlanes: this.clipPlanes,
            color: 0xcbd5e1,
            emissive: c1,
            emissiveIntensity: 0.08,
            metalness: 0.36,
            roughness: 0.48,
            clearcoat: 0.0,
            envMapIntensity: 0.20
          })
        );
        const hMesh = new THREE.Mesh(hGeo, hMat);
        hMesh.scale.set(hFit, hFit, hFit);
        hMesh.position.set(nm.x3d, nm.y3d - nm.height3d * (usedTwoLines ? 0.32 : 0.26), nameZ);
        this.nameGroup.add(hMesh);
      }
    }

    // 3. NIVEL O PUESTO (#1, #2, #3, SUB, VIP) EN NÚMEROS/LETRAS 3D BISELADOS SIN DEFORMACIÓN
    const lv = sockets.level;
    const lvlStr = person.badgeText ? String(person.badgeText).toUpperCase().slice(0, 4) : String(level);

    if (pIdx >= 5 || isCapsule) {
      const discGeo = new THREE.CircleGeometry(lv.radius3d * (isCapsule ? 0.78 : 0.80), 6);
      const discMat = new THREE.MeshStandardMaterial({
        color: 0x050814,
        metalness: 0.10,
        roughness: 0.84,
        envMapIntensity: 0.06,
        transparent: true,
        opacity: isCapsule ? 0.84 : 0.92
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.z = isCapsule ? 0 : Math.PI / 6;
      disc.position.set(lv.x3d, lv.y3d, isCapsule ? 0.245 : relief * 0.66);
      this.levelGroup.add(disc);
    }

    const lvlMat = this.create3DTextMaterial(
      config.textFinish || 'auto',
      config.levelColorOverride || config.nameColor || '#ffffff',
      pal,
      accentSource,
      true,
      false
    );

    const lvlGeo = new TextGeometry(lvlStr, {
      font,
      size: 0.26,
      depth: Math.max(0.018, textDepth * 0.95),
      curveSegments: 8,
      bevelEnabled: true,
      bevelThickness: Math.min(0.011, textDepth * 0.3),
      bevelSize: 0.0045,
      bevelSegments: 4
    });
    lvlGeo.computeBoundingBox();
    const lbb = lvlGeo.boundingBox;
    const lgw = Math.max(0.01, lbb.max.x - lbb.min.x);
    const lgh = Math.max(0.01, lbb.max.y - lbb.min.y);
    lvlGeo.translate(-(lbb.min.x + lgw * 0.5), -(lbb.min.y + lgh * 0.5), 0);

    const lvlFit = Math.min((lv.radius3d * 1.18) / lgw, (lv.radius3d * 1.05) / lgh);
    const lvlMesh = new THREE.Mesh(lvlGeo, lvlMat);
    lvlMesh.scale.set(lvlFit, lvlFit, lvlFit);
    lvlMesh.position.set(lv.x3d, lv.y3d, isCapsule ? 0.262 : (pIdx >= 5 ? relief * 0.72 : relief * 0.45));
    this.levelGroup.add(lvlMesh);

    // 4. Posicionar destellos ópticos cinematográficos sobre corona y puntas de alas
    const hw = plaqueMeta.worldWidth * 0.44;
    const hh = plaqueMeta.worldHeight * 0.42;
    this.flareTL.position.set(-hw * 0.80, hh * 0.72, 0.38);
    this.flareTR.position.set(hw * 0.78, hh * 0.72, 0.38);
    this.flareBR.position.set(hw * 0.52, -hh * 0.54, 0.38);
    const showFlares = Boolean(config.showStarGlints);
    this.flareTL.visible = showFlares;
    this.flareTR.visible = showFlares && pIdx >= 4;
    this.flareBR.visible = showFlares && pIdx >= 2;
  }

  updateCapsuleArticulation(dt, realDt = dt) {
    if (this.activeCollection !== 'capsules' || !this.activeCapsuleEntry) return;
    const { partsMap, energyMat, accentMats, backHoloMat } = this.activeCapsuleEntry;
    const tier = this.capsuleState.tierIndex || 1;
    const animOn = this.capsuleState.partAnim !== false;

    // Actualizar uniforms de texturas animadas del chasis, piezas y reverso (@insommnia__)
    if (energyMat) {
      energyMat.uniforms.uTime.value = this.t;
      energyMat.uniforms.uTilt.value.set(this.currentRx, this.currentRy);
    }
    for (const accMat of accentMats || []) {
      accMat.uniforms.uTime.value = this.t;
      accMat.uniforms.uTilt.value.set(this.currentRx, this.currentRy);
    }
    if (backHoloMat) {
      backHoloMat.uniforms.uTime.value = this.t;
      backHoloMat.uniforms.uTilt.value.set(this.currentRx, this.currentRy);
    }

    // Helper: aplica desplazamiento (dx,dy,dz) y rotación (rx,ry,rz) en espacio de pantalla (+X derecha, +Y arriba, +Z hacia cámara)
    // convirtiendo exactamente al espacio local glTF bajo sceneGroup.rotation.x = +90°!
    const setPartTransform = (name, dx = 0, dy = 0, dz = 0, rx = 0, ry = 0, rz = 0, sc = 1.0) => {
      const rec = partsMap.get(name);
      if (!rec) return;
      rec.obj.position.set(rec.restPos.x + dx, rec.restPos.y + dz, rec.restPos.z - dy);
      rec.obj.rotation.set(rec.restRot.x + rx, rec.restRot.y + rz, rec.restRot.z - ry);
      rec.obj.scale.set(rec.restScale.x * sc, rec.restScale.y * sc, rec.restScale.z * sc);
    };

    if (!animOn) {
      for (const name of partsMap.keys()) setPartTransform(name);
      if (this.avatarGroup) { this.avatarGroup.position.set(0, 0, 0); this.avatarGroup.scale.setScalar(1); }
      if (this.nameGroup) { this.nameGroup.position.set(0, 0, 0); }
      if (this.levelGroup) { this.levelGroup.position.set(0, 0, 0); }
      return;
    }

    // Progreso escalonado de ensamblaje mecánico 3D (usa realDt para terminar siempre en tiempo exacto!)
    const easeOutBack = (u) => {
      const c = Math.max(0, Math.min(1, u));
      return 1 + 1.55 * Math.pow(c - 1, 3) + 0.55 * Math.pow(c - 1, 2);
    };
    const easeOutCubic = (u) => {
      const c = Math.max(0, Math.min(1, u));
      return 1 - Math.pow(1 - c, 3);
    };
    const seg = (p, t0, t1) => Math.max(0, Math.min(1, (p - t0) / Math.max(0.01, t1 - t0)));

    let aFrame = 1, aBase = 1, aRing = 1, aName = 1, aLevel = 1, aCrown = 1, aWings = 1;
    let assemblyActive = false;

    if (this.capsuleAssembly.active) {
      assemblyActive = true;
      this.capsuleAssembly.elapsed += realDt;
      const p = Math.min(1, this.capsuleAssembly.elapsed / Math.max(0.35, this.capsuleAssembly.duration));
      aBase = easeOutCubic(seg(p, 0.00, 0.36));
      aFrame = easeOutCubic(seg(p, 0.02, 0.42));
      aRing = easeOutBack(seg(p, 0.14, 0.62));
      aName = easeOutBack(seg(p, 0.22, 0.70));
      aLevel = easeOutBack(seg(p, 0.28, 0.74));
      aCrown = easeOutBack(seg(p, 0.34, 0.84));
      aWings = easeOutBack(seg(p, 0.42, 0.96));
      if (p >= 1) this.capsuleAssembly.active = false;
    }

    // Factor suave para mezclar la coreografía idle una vez terminado el ensamblaje
    const idleBlend = assemblyActive ? Math.max(0, Math.min(1, (this.capsuleAssembly.elapsed / this.capsuleAssembly.duration - 0.72) / 0.28)) : 1.0;
    const t = this.t;

    // 1. BASE & MARCO + REVERSO (ensamblaje de precisión sin salirse del encuadre)
    const frameDz = (1 - aFrame) * -0.62;
    const baseDy = (1 - aBase) * -0.52;
    const baseDz = (1 - aBase) * -0.24;
    setPartTransform('Part_Frame', 0, 0, frameDz, 0, 0, 0, 0.88 + 0.12 * aFrame);
    setPartTransform('Part_Back', 0, 0, frameDz, 0, 0, 0, 0.88 + 0.12 * aFrame);
    setPartTransform('Part_Base', 0, baseDy, baseDz);

    // 2. CORONA SUPERIOR (progresiva por Tier: respira en T1-2 -> levita con elegancia en T3-6!)
    const crownBreath = Math.sin(t * (1.35 + tier * 0.12)) * 0.5 + 0.5;
    const crownIdleDy = idleBlend * (tier === 1 ? 0.014 * crownBreath : (0.018 + tier * 0.011) * crownBreath);
    const crownIdleDz = idleBlend * (tier >= 3 ? (0.010 + tier * 0.005) * crownBreath : 0);
    const crownIdleRx = idleBlend * (tier >= 4 ? Math.sin(t * 1.1) * 0.04 : 0);
    const crownDy = (1 - aCrown) * 0.58 + crownIdleDy;
    const crownDz = (1 - aCrown) * 0.26 + crownIdleDz;
    setPartTransform('Part_Crown', 0, crownDy, crownDz, crownIdleRx, 0, 0);

    // 3. ANILLO CENTRAL DEL AVATAR (gira 180° al ensamblarse + mecanismo relojero/orbital progresivo por Tier!)
    let ringIdleRz = 0;
    let ringIdleDz = 0;
    if (tier === 2) {
      const cyc = (t * 0.20) % 1;
      const pulse = cyc < 0.28 ? Math.sin((cyc / 0.28) * Math.PI) : 0;
      ringIdleRz = pulse * 0.52;
      ringIdleDz = pulse * 0.022;
    } else if (tier === 3) {
      const cyc = (t * 0.22) % 1;
      const pulse = cyc < 0.34 ? Math.sin((cyc / 0.34) * Math.PI) : 0;
      ringIdleRz = pulse * 0.78;
      ringIdleDz = pulse * 0.028;
    } else if (tier === 4) {
      const cyc = (t * 0.24) % 1;
      const pulse = cyc < 0.36 ? Math.sin((cyc / 0.36) * Math.PI) : 0;
      ringIdleRz = pulse * (Math.PI * 0.5) + Math.sin(t * 0.9) * 0.08;
      ringIdleDz = pulse * 0.036;
    } else if (tier >= 5) {
      const omega = tier >= 6 ? 0.45 : 0.28;
      ringIdleRz = t * omega;
      ringIdleDz = (0.018 + Math.sin(t * 1.8) * 0.018);
    }
    const ringRz = (1 - aRing) * Math.PI + idleBlend * ringIdleRz;
    const ringDz = (1 - aRing) * 0.46 + idleBlend * ringIdleDz;
    setPartTransform('Part_AvatarRing', 0, 0, ringDz, 0, 0, ringRz);

    // Sincronizar Avatar central suavemente durante ensamblaje
    if (this.avatarGroup) {
      this.avatarGroup.position.set(0, 0, frameDz);
      this.avatarGroup.scale.setScalar(0.88 + 0.12 * aFrame);
    }

    // 4. PLACA DEL NOMBRE + LETRAS 3D SINCRONIZADAS!
    const nmFloat = Math.sin(t * 1.45 - 0.8) * 0.5 + 0.5;
    const nmIdleDz = idleBlend * (tier >= 3 ? (0.012 + (tier - 2) * 0.008) * nmFloat : 0.006 * nmFloat);
    const nmDy = (1 - aName) * -0.24;
    const nmDz = (1 - aName) * 0.48 + nmIdleDz;
    setPartTransform('Part_Nameplate', 0, nmDy, nmDz);
    if (this.nameGroup) {
      this.nameGroup.position.set(0, nmDy, nmDz);
    }

    // 5. GEMA DE NIVEL + NÚMERO 3D SINCRONIZADO!
    const lvPulse = Math.sin(t * 2.1) * 0.5 + 0.5;
    const lvIdleDz = idleBlend * (0.010 + tier * 0.005) * lvPulse;
    const lvDy = (1 - aLevel) * -0.30;
    const lvDz = (1 - aLevel) * 0.40 + lvIdleDz;
    const lvSc = 1.0 + idleBlend * (tier >= 4 ? 0.032 * lvPulse : 0.014 * lvPulse);
    setPartTransform('Part_LevelGem', 0, lvDy, lvDz, 0, 0, 0, lvSc);
    if (this.levelGroup) {
      this.levelGroup.position.set(0, lvDy, lvDz);
    }

    // 6. ALAS CRISTALINAS ARTICULADAS (TIERS 4, 5 Y 6!):
    // - En entrada/ensamblaje: las alas vuelan desde los LADOS EXTERIORES (-2.55 / +2.55) y se acoplan suavemente a la carta!
    // - En idle y giros: se SEPARAN HACIA AFUERA (jamás retroceden ni chocan con el cuerpo de la carta!)
    if (partsMap.has('Part_WingLeft') || partsMap.has('Part_WingRight')) {
      const sideApproach = (1 - aWings) * 2.55;
      const approachDy = (1 - aWings) * 0.28;
      const approachRz = (1 - aWings) * 0.18;
      const approachDz = (1 - aWings) * 0.24;

      // En reposo quedan pegadas al borde de la carta; SOLO al aletear o girar se separan ligeramente hacia afuera para JAMÁS traspasar la carta!
      const spinSep = Math.min(0.11, Math.abs(Math.sin(this.plaquePivot.rotation.y)) * 0.11);

      let idleWingForward = 0; // SIEMPRE >= 0 (aletea suavemente hacia afuera/adelante, nunca retrocede atravesando el marco!)
      let idleWingOut = 0;     // 0 en reposo -> se separa hacia afuera SOLO durante el pulso de aleteo!
      let idleWingDy = 0;
      let idleWingDz = 0;

      if (tier === 4) {
        const cyc = (t * 0.24) % 1;
        const spread = cyc < 0.34 ? Math.sin((cyc / 0.34) * Math.PI) : 0;
        const breath = 0.5 + 0.5 * Math.sin(t * 1.55);
        idleWingOut = 0.075 * spread + 0.012 * breath;
        idleWingForward = 0.10 * spread + 0.025 * breath;
        idleWingDy = Math.sin(t * 1.55) * 0.024 + 0.035 * spread;
        idleWingDz = 0.022 * spread;
      } else if (tier === 5) {
        const cyc = (t * 0.26) % 1;
        const surge = cyc < 0.38 ? Math.sin((cyc / 0.38) * Math.PI) : 0;
        const breath = 0.5 + 0.5 * Math.sin(t * 1.80);
        idleWingOut = 0.095 * surge + 0.016 * breath;
        idleWingForward = 0.12 * surge + 0.03 * breath;
        idleWingDy = Math.sin(t * 1.80) * 0.032 + 0.045 * surge;
        idleWingDz = 0.032 * surge + 0.012 * breath;
      } else {
        const cyc = (t * 0.28) % 1;
        const flourish = cyc < 0.42 ? Math.sin((cyc / 0.42) * Math.PI) : 0;
        const flutter = 0.5 + 0.5 * Math.sin(t * 2.05);
        idleWingOut = 0.115 * flourish + 0.020 * flutter;
        idleWingForward = 0.14 * flourish + 0.035 * flutter;
        idleWingDy = Math.sin(t * 2.05) * 0.038 + 0.055 * flourish;
        idleWingDz = 0.042 * flourish + 0.016 * flutter;
      }

      // Izquierda va hacia -X (más afuera), Derecha va hacia +X (más afuera); ángulos abren solo al frente!
      const totalOut = idleBlend * idleWingOut + spinSep;
      const leftDx = -sideApproach - totalOut;
      const rightDx = sideApproach + totalOut;
      const wingDy = approachDy + idleBlend * idleWingDy;
      const wingDz = approachDz + idleBlend * idleWingDz;
      const leftRy = idleBlend * idleWingForward;
      const rightRy = -idleBlend * idleWingForward;

      setPartTransform('Part_WingLeft', leftDx, wingDy, wingDz, 0, leftRy, approachRz);
      setPartTransform('Part_WingRight', rightDx, wingDy, wingDz, 0, rightRy, -approachRz);
    }
  }

  setSpeed(speed) {
    this.speed = Math.max(0.5, Math.min(1.8, Number(speed) || 1.0));
  }

  // =========================================================================
  // PODIO REAL 3D (ORO 24K #1 + PLATA #2 + BRONCE #3 + CORONA FLOTANTE)
  // =========================================================================
  async ensurePodiumLoaded() {
    if (this.podiumEntry && this.podiumMeta) return this.podiumEntry;
    const vQuery = this.assetVersion ? `?v=${encodeURIComponent(this.assetVersion)}` : '';
    const metaRes = await fetch(`/models/podium/podium_meta.json${vQuery}`);
    this.podiumMeta = await metaRes.json();

    const gltf = await loadAsset(this.podiumMeta.model, (u) => this.gltfLoader.loadAsync(u));
    const root = gltf.scene;
    const partsMap = {};

    this.podiumGroup.clear();

    // Cada pieza de Blender (Pillar_1, Pillar_2, Pillar_3, Crown_Top) se monta en un Group erguido (Y-arriba, +Z hacia cámara)
    // para que las animaciones de subida y los sockets locales (avatar, nombre, puntaje) coincidan al milímetro!
    for (const topObj of [...root.children]) {
      const name = topObj.name || '';
      if (!name) continue;

      topObj.traverse((ch) => {
        if (!ch.isMesh) return;
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        for (const m of mats) {
          if (!m) continue;
          m.transparent = true;
          m.alphaTest = 0.08;
          m.side = THREE.DoubleSide;
          if (m.color && m.name && !m.name.includes('_Side')) {
            m.color.setRGB(1.06, 1.06, 1.06);
          }
          if (typeof m.envMapIntensity === 'number') m.envMapIntensity = 0.92;
          if (typeof m.roughness === 'number') m.roughness = Math.max(0.22, m.roughness);
          m.needsUpdate = true;
        }
      });

      // Blender (x, y, 0) exportado con export_yup=True llega como (x, 0, -y)
      const metaPart = this.podiumMeta?.parts?.[name];
      const baseX = metaPart ? Number(metaPart.x) : topObj.position.x;
      const baseY = metaPart ? Number(metaPart.y) : -topObj.position.z;
      const baseZ = metaPart ? Number(metaPart.z || 0) : topObj.position.y;

      const partWrapper = new THREE.Group();
      partWrapper.name = name;
      partWrapper.position.set(baseX, baseY, baseZ);
      partWrapper.userData.basePos = new THREE.Vector3(baseX, baseY, baseZ);
      partWrapper.userData.baseRot = new THREE.Euler(0, 0, 0);
      partWrapper.userData.baseScale = new THREE.Vector3(1, 1, 1);

      topObj.position.set(0, 0, 0);
      topObj.rotation.set(Math.PI / 2, 0, 0);
      partWrapper.add(topObj);

      this.podiumGroup.add(partWrapper);
      partsMap[name] = partWrapper;
    }

    this.podiumEntry = { root: this.podiumGroup, partsMap };
    return this.podiumEntry;
  }

  preloadRoyalPodium() {
    this.ensurePodiumLoaded().catch(() => {});
  }

  clearPodiumDynamicNodes() {
    for (const node of this.podiumDynamicNodes) {
      if (node.parent) node.parent.remove(node);
      node.traverse((ch) => {
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) {
          const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
          for (const m of mats) {
            if (m.map && m.map.userData?.disposeOnClear) m.map.dispose();
            m.dispose();
          }
        }
      });
    }
    this.podiumDynamicNodes = [];
  }

  /**
   * Crea una placa de nombre de ALTO CONTRASTE súper legible en cámara sobre el nameplate de cada pilar
   * (soporta 100% Emojis a color + Unicode de TikTok, 0 símbolos "?").
   */
  createPodiumNameBanner(rawName, rank, accentHex, accentHex2, fontFamily = 'Cinzel') {
    const clean = this.cleanDisplayString(rawName || `TOP #${rank}`, 22) || `TOP #${rank}`;
    const cssFont = this.resolveCssFontFamily(fontFamily);
    const fontStack = `'${cssFont}', 'Montserrat', 'Segoe UI', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif`;

    const cw = 960;
    const ch = 260;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');

    // Fondo obsidiana biselado con borde metálico brillante (oro/plata/bronce) para máxima legibilidad en cámara!
    const pad = 14;
    const cut = 34;
    ctx.beginPath();
    ctx.moveTo(pad + cut, pad);
    ctx.lineTo(cw - pad - cut, pad);
    ctx.lineTo(cw - pad, ch * 0.5);
    ctx.lineTo(cw - pad - cut, ch - pad);
    ctx.lineTo(pad + cut, ch - pad);
    ctx.lineTo(pad, ch * 0.5);
    ctx.closePath();

    const bgGrad = ctx.createLinearGradient(0, pad, 0, ch - pad);
    bgGrad.addColorStop(0, 'rgba(10, 14, 28, 0.96)');
    bgGrad.addColorStop(0.5, 'rgba(5, 7, 16, 0.98)');
    bgGrad.addColorStop(1, 'rgba(14, 18, 34, 0.96)');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    const borderGrad = ctx.createLinearGradient(0, 0, cw, ch);
    borderGrad.addColorStop(0, '#ffffff');
    borderGrad.addColorStop(0.35, accentHex);
    borderGrad.addColorStop(0.7, accentHex2);
    borderGrad.addColorStop(1, '#ffffff');
    ctx.lineWidth = 10;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();

    // Auto-ajustar tamaño de letra para llenar casi todo el cartelón sin cortarse
    const maxTextW = cw - 110;
    let fontSize = rank === 1 ? 112 : 102;
    ctx.font = `900 ${fontSize}px ${fontStack}`;
    let measured = ctx.measureText(clean).width;
    if (measured > maxTextW) {
      fontSize = Math.max(46, Math.floor(fontSize * (maxTextW / measured)));
      ctx.font = `900 ${fontSize}px ${fontStack}`;
      measured = ctx.measureText(clean).width;
    }

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const graphemes = this.splitGraphemes(clean);
    let curX = (cw - measured) * 0.5;
    const cy = ch * 0.52;

    const txtGrad = ctx.createLinearGradient(0, cy - fontSize * 0.55, 0, cy + fontSize * 0.55);
    txtGrad.addColorStop(0, '#ffffff');
    txtGrad.addColorStop(0.55, rank === 1 ? '#fef08a' : '#f1f5f9');
    txtGrad.addColorStop(1, accentHex);

    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(6, fontSize * 0.10);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.95)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 12;

    for (const g of graphemes) {
      const gw = ctx.measureText(g).width;
      if (this.isEmojiGrapheme(g)) {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(g, curX, cy);
        ctx.restore();
      } else {
        ctx.strokeText(g, curX, cy);
        ctx.fillStyle = txtGrad;
        ctx.fillText(g, curX, cy);
      }
      curX += gw;
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.userData = { disposeOnClear: true };

    const worldW = rank === 1 ? 1.54 : 1.38;
    const worldH = worldW * (ch / cw);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW, worldH),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false })
    );
    mesh.renderOrder = 10;
    return mesh;
  }

  /**
   * Crea el emblema luminoso gigante de Puesto (#1/#2/#3) + Puntaje (ej. 24,800 PTS) en la columna de mármol
   * para que sea 100% legible a distancia en la transmisión de TikTok LIVE!
   */
  createPodiumScoreCard(rank, scoreText, accentHex, accentHex2) {
    const cw = 540;
    const ch = 460;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');

    // Fondo sutil oscuro redondeado para contraste cristalino sobre el mármol del pilar
    const pad = 18;
    const r = 34;
    ctx.beginPath();
    ctx.roundRect(pad, pad, cw - pad * 2, ch - pad * 2, r);
    const bg = ctx.createLinearGradient(0, pad, 0, ch - pad);
    bg.addColorStop(0, 'rgba(6, 9, 20, 0.86)');
    bg.addColorStop(1, 'rgba(10, 14, 28, 0.90)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    // Número gigante de puesto (#1 / #2 / #3)
    const rankStr = `#${rank}`;
    ctx.font = `900 185px 'Cinzel', 'Montserrat', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rGrad = ctx.createLinearGradient(0, 70, 0, 265);
    rGrad.addColorStop(0, '#ffffff');
    rGrad.addColorStop(0.42, accentHex);
    rGrad.addColorStop(1, accentHex2);
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(0,0,0,0.92)';
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 24;
    ctx.strokeText(rankStr, cw * 0.5, 168);
    ctx.fillStyle = rGrad;
    ctx.fillText(rankStr, cw * 0.5, 168);

    // Línea divisoria brillante
    ctx.shadowBlur = 0;
    const lineGrad = ctx.createLinearGradient(60, 0, cw - 60, 0);
    lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
    lineGrad.addColorStop(0.5, accentHex);
    lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lineGrad;
    ctx.fillRect(60, 272, cw - 120, 4);

    // Puntaje / Monedas / Taps bien grandes y blancos
    const cleanScore = String(scoreText || '').toUpperCase().slice(0, 18);
    let sFont = 76;
    ctx.font = `900 ${sFont}px 'Montserrat', 'Orbitron', sans-serif`;
    const mw = ctx.measureText(cleanScore).width;
    if (mw > cw - 72) {
      sFont = Math.max(40, Math.floor(sFont * ((cw - 72) / mw)));
      ctx.font = `900 ${sFont}px 'Montserrat', 'Orbitron', sans-serif`;
    }
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.92)';
    ctx.strokeText(cleanScore, cw * 0.5, 354);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(cleanScore, cw * 0.5, 354);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.userData = { disposeOnClear: true };

    const worldW = rank === 1 ? 0.96 : 0.86;
    const worldH = worldW * (ch / cw);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW, worldH),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false })
    );
    mesh.renderOrder = 9;
    return mesh;
  }

  triggerPodiumBurstAt(worldX, worldY, colorA, colorB, strong = false) {
    this.bloomImpulse = Math.max(this.bloomImpulse, strong ? 0.22 : 0.14);
    if (strong) this.cameraShake = Math.max(this.cameraShake, 0.15);
    this.auraUniforms.uBurst.value = Math.max(this.auraUniforms.uBurst.value, strong ? 1.0 : 0.65);

    const cList = [new THREE.Color(colorA), new THREE.Color(colorB), new THREE.Color('#ffffff')];
    for (let i = 0; i < this.burstCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (strong ? 2.6 : 1.8) + Math.random() * (strong ? 4.4 : 2.8);
      this.burstPositions[i * 3] = worldX + (Math.random() - 0.5) * 0.9;
      this.burstPositions[i * 3 + 1] = worldY + (Math.random() - 0.5) * 1.0;
      this.burstPositions[i * 3 + 2] = 0.45;
      this.burstVelocities[i * 3] = Math.cos(ang) * spd;
      this.burstVelocities[i * 3 + 1] = Math.sin(ang) * spd + (strong ? 1.4 : 0.9);
      this.burstVelocities[i * 3 + 2] = (Math.random() - 0.3) * 2.2;
      const col = cList[i % cList.length];
      this.burstColors[i * 3] = col.r;
      this.burstColors[i * 3 + 1] = col.g;
      this.burstColors[i * 3 + 2] = col.b;
    }
    this.burstPoints.geometry.attributes.position.needsUpdate = true;
    this.burstPoints.geometry.attributes.color.needsUpdate = true;
    this.burstLife = 1.0;
  }

  /**
   * Activa el Podio Real 3D de 4 piezas con los Top 3 ganadores (fotos, nombres grandes y puntajes)
   * y dispara la animación escalonada: #3 Bronce -> #2 Plata -> #1 Oro + Corona Real Flotante!
   */
  async showRoyalPodium(items, config, { onRankReveal = null } = {}) {
    const entry = await this.ensurePodiumLoaded();
    this.clearPodiumDynamicNodes();

    this.podiumMode = true;
    this.modelContainer.visible = false;
    this.dynamicLayer.visible = false;
    this.orbitShardsGroup.visible = false;
    this.podiumGroup.visible = true;
    this.plaquePivot.visible = true;

    // Fondo imperial dorado + azul real + púrpura
    this.auraUniforms.uMode.value = 5;
    this.auraUniforms.uColor1.value.set('#ffd166');
    this.auraUniforms.uColor2.value.set('#38bdf8');
    this.auraUniforms.uColor3.value.set('#c084fc');
    this.rimLeft.color.set('#7dd3fc');
    this.rimRight.color.set('#ffd166');

    this.activePlaqueW = this.podiumMeta.worldWidth || 4.55;
    this.activePlaqueH = this.podiumMeta.worldHeight || 5.05;
    this.updateCameraFit();

    const byRank = {};
    for (const item of items || []) {
      const r = Number(item?.rank) || 0;
      if (r >= 1 && r <= 3) byRank[String(r)] = item;
    }

    for (const rankStr of ['1', '2', '3']) {
      const slot = this.podiumMeta.slots[rankStr];
      const pillarMesh = entry.partsMap[slot?.pillar];
      if (!slot || !pillarMesh) continue;

      const winner = byRank[rankStr] || null;
      const rankNum = Number(rankStr);
      const zFront = (slot.zSurface || 0.14) + 0.072;

      // 1) AVATAR CIRCULAR SÚPER NÍTIDO DENTRO DEL MEDALLÓN DEL PILAR
      const av = slot.avatar;
      const firstG = winner ? (this.splitGraphemes((winner.nickname || winner.username || rankStr).trim())[0] || rankStr) : rankStr;
      const initial = this.isEmojiGrapheme(firstG) ? firstG : firstG.toUpperCase();
      const palTmp = { c1: slot.accent, c2: slot.accent2, c3: '#ffffff', metal: '#f8fafc' };
      let avTex = this.buildFallbackAvatarTexture(winner ? initial : `#${rankNum}`, palTmp, slot.accent);
      let isRealPhoto = false;

      if (winner?.avatarUrl) {
        try {
          if (this.avatarTexCache.has(winner.avatarUrl)) {
            avTex = this.avatarTexCache.get(winner.avatarUrl);
            isRealPhoto = true;
          } else {
            const loadedTex = await this.texLoader.loadAsync(winner.avatarUrl);
            loadedTex.colorSpace = THREE.SRGBColorSpace;
            this.avatarTexCache.set(winner.avatarUrl, loadedTex);
            avTex = loadedTex;
            isRealPhoto = true;
          }
        } catch { /* usar fallback inicial */ }
      }

      const avMesh = new THREE.Mesh(
        new THREE.CircleGeometry(av.radius3d * 0.99, 64),
        new THREE.MeshBasicMaterial({ map: avTex, color: isRealPhoto ? 0xffffff : 0xf1f5f9, toneMapped: false })
      );
      avMesh.position.set(av.lx, av.ly, zFront);
      avMesh.renderOrder = 8;
      pillarMesh.add(avMesh);
      this.podiumDynamicNodes.push(avMesh);

      // Aro luminoso delgado alrededor de la foto para que brille en cámara
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(av.radius3d * 0.96, av.radius3d * 1.05, 64),
        new THREE.MeshBasicMaterial({ color: slot.accent, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      ringMesh.position.set(av.lx, av.ly, zFront + 0.008);
      ringMesh.renderOrder = 9;
      pillarMesh.add(ringMesh);
      this.podiumDynamicNodes.push(ringMesh);

      if (winner) {
        // 2) CARTELÓN DE NOMBRE ULTRA VISIBLE (CON EMOJIS A COLOR + UNICODE!)
        const nm = slot.nameplate;
        const nameBanner = this.createPodiumNameBanner(
          winner.nickname || winner.username || `TOP #${rankNum}`,
          rankNum,
          slot.accent,
          slot.accent2,
          config?.fontFamily || 'Cinzel'
        );
        nameBanner.position.set(nm.lx, nm.ly, zFront + 0.055);
        pillarMesh.add(nameBanner);
        this.podiumDynamicNodes.push(nameBanner);

        // 3) EMBLEMA GIGANTE DE PUESTO (#1/#2/#3) + PUNTAJE SOBRE LA COLUMNA DE MÁRMOL
        const sh = slot.shaft;
        const scoreCard = this.createPodiumScoreCard(
          rankNum,
          winner.subtitle || `${Number(winner.score || 0).toLocaleString('es-MX')} PTS`,
          slot.accent,
          slot.accent2
        );
        scoreCard.position.set(sh.lx, sh.ly + 0.02, zFront + 0.045);
        pillarMesh.add(scoreCard);
        this.podiumDynamicNodes.push(scoreCard);
      }
    }

    // Preparar posiciones iniciales ocultas abajo/arriba para la entrada cinematográfica #3 -> #2 -> #1 + Corona!
    const pm = entry.partsMap;
    for (const k of ['Pillar_3', 'Pillar_2', 'Pillar_1']) {
      if (pm[k]) {
        pm[k].position.copy(pm[k].userData.basePos);
        pm[k].position.y -= 6.4;
        pm[k].scale.setScalar(0.86);
        pm[k].visible = false;
      }
    }
    if (pm.Crown_Top) {
      pm.Crown_Top.position.copy(pm.Crown_Top.userData.basePos);
      pm.Crown_Top.position.y += 3.8;
      pm.Crown_Top.scale.setScalar(0.5);
      pm.Crown_Top.visible = false;
    }

    this.podiumAnim = {
      active: true,
      elapsed: 0,
      fired3: false,
      fired2: false,
      fired1: false,
      firedCrown: false,
      byRank,
      onRankReveal
    };
    return true;
  }

  hideRoyalPodium() {
    if (!this.podiumMode) return;
    this.podiumMode = false;
    this.podiumAnim.active = false;
    this.podiumGroup.visible = false;
    this.modelContainer.visible = true;
    this.dynamicLayer.visible = true;
    this.orbitShardsGroup.visible = true;
    this.clearPodiumDynamicNodes();
    if (this.currentRenderState) {
      this.updatePlaque(this.currentRenderState);
    }
  }

  updatePodiumAnimation(realDt) {
    if (!this.podiumMode || !this.podiumEntry) return;
    const pm = this.podiumEntry.partsMap;
    const a = this.podiumAnim;
    a.elapsed += realDt;
    const t = a.elapsed;

    const easeOutBack = (x) => {
      const c1 = 1.45;
      const c3 = c1 + 1;
      const k = Math.max(0, Math.min(1, x));
      return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
    };

    // 1) PILAR #3 BRONCE (DERECHA): t = 0.05s -> 1.15s
    if (pm.Pillar_3) {
      if (t >= 0.05) {
        pm.Pillar_3.visible = true;
        if (!a.fired3) {
          a.fired3 = true;
          this.triggerPodiumBurstAt(1.42, 0.1, '#f0abfc', '#fb923c', false);
          if (a.onRankReveal) a.onRankReveal(3, a.byRank?.['3'] || {});
        }
        const p3 = Math.min(1, (t - 0.05) / 1.05);
        const e3 = easeOutBack(p3);
        pm.Pillar_3.position.y = pm.Pillar_3.userData.basePos.y - (1 - e3) * 5.8;
        pm.Pillar_3.scale.setScalar(0.88 + 0.12 * Math.min(1, p3 * 1.4));
      }
    }

    // 2) PILAR #2 PLATA (IZQUIERDA): t = 1.35s -> 2.45s
    if (pm.Pillar_2) {
      if (t >= 1.35) {
        pm.Pillar_2.visible = true;
        if (!a.fired2) {
          a.fired2 = true;
          this.triggerPodiumBurstAt(-1.42, 0.3, '#7dd3fc', '#38bdf8', false);
          if (a.onRankReveal) a.onRankReveal(2, a.byRank?.['2'] || {});
        }
        const p2 = Math.min(1, (t - 1.35) / 1.05);
        const e2 = easeOutBack(p2);
        pm.Pillar_2.position.y = pm.Pillar_2.userData.basePos.y - (1 - e2) * 5.8;
        pm.Pillar_2.scale.setScalar(0.88 + 0.12 * Math.min(1, p2 * 1.4));
      }
    }

    // 3) PILAR #1 ORO IMPERIAL 24K (CENTRO): t = 2.65s -> 3.80s
    if (pm.Pillar_1) {
      if (t >= 2.65) {
        pm.Pillar_1.visible = true;
        if (!a.fired1) {
          a.fired1 = true;
          this.triggerPodiumBurstAt(0, 0.5, '#ffd166', '#f59e0b', true);
          if (a.onRankReveal) a.onRankReveal(1, a.byRank?.['1'] || {});
        }
        const p1 = Math.min(1, (t - 2.65) / 1.10);
        const e1 = easeOutBack(p1);
        pm.Pillar_1.position.y = pm.Pillar_1.userData.basePos.y - (1 - e1) * 6.2;
        pm.Pillar_1.scale.setScalar(0.88 + 0.12 * Math.min(1, p1 * 1.4));
      }
    }

    // 4) CORONA REAL FLOTANTE: desciende girando en t = 3.15s -> 4.35s y luego flota majestuosa sobre el #1!
    if (pm.Crown_Top) {
      if (t >= 3.15) {
        pm.Crown_Top.visible = true;
        if (!a.firedCrown) {
          a.firedCrown = true;
          this.bloomImpulse = 0.22;
        }
        const pc = Math.min(1, (t - 3.15) / 1.15);
        const ec = easeOutBack(pc);
        const hoverY = pc >= 1 ? Math.sin((t - 4.30) * 2.4) * 0.085 : 0;
        pm.Crown_Top.position.y = pm.Crown_Top.userData.basePos.y + (1 - ec) * 3.4 + hoverY;
        pm.Crown_Top.rotation.y = (1 - Math.min(1, pc)) * Math.PI * 2 + (pc >= 1 ? Math.sin((t - 4.30) * 1.6) * 0.16 : 0);
        pm.Crown_Top.scale.setScalar(0.65 + 0.35 * Math.min(1, pc * 1.3));
      }
    }

    // 5) DESTAQUE SECUENCIAL SUAVE (t > 4.5s): resalta #3 -> #2 -> #1 con pulso sutil para que se lean perfecto!
    if (t > 4.5) {
      const cycle = (t - 4.5) % 6.0;
      const boost3 = cycle < 1.8 ? Math.sin((cycle / 1.8) * Math.PI) * 0.045 : 0;
      const boost2 = cycle >= 1.8 && cycle < 3.6 ? Math.sin(((cycle - 1.8) / 1.8) * Math.PI) * 0.045 : 0;
      const boost1 = cycle >= 3.6 ? Math.sin(((cycle - 3.6) / 2.4) * Math.PI) * 0.055 : 0;
      if (pm.Pillar_3) pm.Pillar_3.scale.setScalar(1.0 + boost3);
      if (pm.Pillar_2) pm.Pillar_2.scale.setScalar(1.0 + boost2);
      if (pm.Pillar_1) pm.Pillar_1.scale.setScalar(1.0 + boost1);
    }
  }

  bindPointer() {
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' || e.buttons > 0) {
        const rect = this.canvas.getBoundingClientRect();
        const rawNx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const nx = this.mirrored ? -rawNx : rawNx; // el lienzo está volteado en Modo Espejo
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        this.pointerActive = true;
        this.pointerRy = Math.max(-1, Math.min(1, nx)) * 0.38;
        this.pointerRx = Math.max(-1, Math.min(1, -ny)) * 0.22;
      }
    });
    this.canvas.addEventListener('pointerleave', () => { this.pointerActive = false; });
    this.canvas.addEventListener('pointerup', () => { this.pointerActive = false; });
  }

  // Modo Espejo: el lienzo se voltea con CSS; aquí solo se corrige la dirección del arrastre
  setMirrored(active) {
    this.mirrored = Boolean(active);
  }

  setFullscreenPure(active) {
    this.fullscreenPure = Boolean(active);
    this.updateCameraFit();
  }

  updateCameraFit() {
    const s = Number(this.currentRenderState?.config?.plaqueScale ?? 1.0);
    const aspect = Math.max(0.32, this.camera.aspect || (window.innerWidth / Math.max(1, window.innerHeight)));
    const fovRad = (34 * Math.PI) / 180;
    const tanHalfV = Math.tan(fovRad / 2);
    const tanHalfH = tanHalfV * aspect;

    // En pantalla completa pura (sin HUD ni textos), la medalla se amplía casi de borde a borde;
    // en Modo Tecno se mantiene GRANDE (~87–89%) jugando justo al límite del salto sin cortarse!
    const fillH = this.technoMode
      ? (this.fullscreenPure ? 0.87 : 0.73)
      : (this.fullscreenPure ? 0.96 : 0.75);
    const fillW = this.technoMode
      ? (this.fullscreenPure ? 0.89 : 0.84)
      : (this.fullscreenPure ? 0.95 : 0.85);

    const padW = this.technoMode ? 1.03 : (this.fullscreenPure ? 1.00 : 1.07);
    const padH = this.technoMode ? 1.04 : (this.fullscreenPure ? 0.97 : 1.05);
    const boxW = Math.max(4.3, (this.activePlaqueW || 4.4) * s * padW);
    const boxH = Math.max(4.4, (this.activePlaqueH || 4.6) * s * padH);

    const zForH = (boxH * 0.5) / (tanHalfV * fillH);
    const zForW = (boxW * 0.5) / (tanHalfH * fillW);
    this.baseCamZ = Math.max(zForH, zForW) + (this.technoMode ? (this.fullscreenPure ? 0.14 : 0.30) : (this.fullscreenPure ? 0.06 : 0.28));
    this.camera.position.z = this.baseCamZ;
    this.camera.updateProjectionMatrix();
  }

  resize() {
    const w = Math.max(1, Math.round(window.visualViewport?.width || window.innerWidth));
    const h = Math.max(1, Math.round(window.visualViewport?.height || window.innerHeight));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.camera.aspect = w / h;
    this.updateCameraFit();
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    if (this.paused) { this.lastNow = performance.now(); return; } // una Escena MVP ocupa la pantalla

    const now = performance.now();
    const realDt = Math.min(1.5, Math.max(0.001, (now - this.lastNow) / 1000));
    const dt = Math.min(0.18, realDt);
    this.lastNow = now;
    this.t += dt * this.speed;

    const autoRy = Math.sin(this.t * 1.2) * 0.25;
    const autoRx = Math.cos(this.t * 0.85) * 0.085;
    const floatY = Math.sin(this.t * 1.35) * 0.09;

    const targetRy = this.pointerActive ? this.pointerRy : autoRy;
    const targetRx = this.pointerActive ? this.pointerRx : autoRx;

    this.currentRy += (targetRy - this.currentRy) * 0.085;
    this.currentRx += (targetRx - this.currentRx) * 0.085;

    let extraRotY = 0;
    let extraRotX = 0;
    let extraRotZ = 0;
    let extraPosY = 0;
    let extraPosX = 0;
    let extraPosZ = 0;
    let extraScale = 1.0;
    let camFovOffset = 0;

    if (this.entrance.active) {
      this.entrance.elapsed += realDt;
      const p = Math.min(1, this.entrance.elapsed / this.entrance.duration);
      const easeOutBack = 1 + 2.0 * Math.pow(p - 1, 3) + 1.0 * Math.pow(p - 1, 2);
      const easeOutCubic = 1 - Math.pow(1 - p, 3);
      const easeInOutCubic = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const st = this.entrance.style;

      if (st === 'capsule-tarot-reveal') {
        // Abre mostrando el reverso tarot vitral (@insommnia__ 180°) con brillo lunar, y luego gira 180° al frente armando las 9 piezas!
        if (p < 0.48) {
          const sp = p / 0.48;
          const e = 1 - Math.pow(1 - sp, 3);
          extraRotY = Math.PI + Math.sin(sp * Math.PI) * 0.14;
          extraRotX = (1 - e) * 0.18;
          extraPosY = (1 - e) * -0.95 + Math.sin(sp * Math.PI) * 0.18;
          extraScale = 0.72 + 0.30 * e;
        } else {
          if (!this.entrance.delayedAssemblyDone && this.activeCollection === 'capsules' && this.capsuleState.partAnim) {
            this.entrance.delayedAssemblyDone = true;
            this.triggerCapsuleAssembly(1.15);
          }
          const sp = (p - 0.48) / 0.52;
          const flipEase = sp < 0.5 ? 4 * sp * sp * sp : 1 - Math.pow(-2 * sp + 2, 3) / 2;
          extraRotY = Math.PI * (1 - flipEase);
          extraPosY = Math.sin(sp * Math.PI) * 0.25;
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.08;
        }
      } else if (st === 'capsule-assembly') {
        // Ensamblaje mecánico 3D: cámara se acerca suavemente mientras las 9 piezas se acoplan!
        extraRotY = Math.sin(p * Math.PI) * 0.32;
        extraScale = 0.82 + 0.18 * easeOutCubic;
      } else if (st === 'capsule-vault-flip') {
        // Entra de frente, gira suave a 180° para presumir el reverso de @insommnia__ y remata en 360° al frente!
        if (p < 0.30) {
          const sp = p / 0.30;
          const e = sp < 0.5 ? 4 * sp * sp * sp : 1 - Math.pow(-2 * sp + 2, 3) / 2;
          extraRotY = Math.PI * e;
          extraScale = 0.84 + 0.16 * e;
        } else if (p < 0.64) {
          const sp = (p - 0.30) / 0.34;
          extraRotY = Math.PI + Math.sin(sp * Math.PI) * 0.16;
          extraPosY = Math.sin(sp * Math.PI) * 0.18;
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.06;
        } else {
          const sp = (p - 0.64) / 0.36;
          const e = 1 - Math.pow(1 - sp, 3);
          extraRotY = Math.PI + Math.PI * e;
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.09;
        }
      } else if (st === 'capsule-wing-bloom') {
        // Giro de 360° veloz mostrando @insommnia__ a mitad de giro y apertura triunfal de alas al llegar al frente!
        extraRotY = (1 - easeInOutCubic) * Math.PI * 2;
        extraPosZ = Math.sin(p * Math.PI) * 0.85;
        extraPosY = Math.sin(p * Math.PI) * 0.32;
        extraScale = 0.65 + 0.35 * easeOutBack;
      } else if (st === 'capsule-prism-orbit') {
        // Órbita prisma 720° en curva 3D mostrando el reverso vitral 2 veces con barrido de lente!
        const ang = (1 - easeOutCubic) * Math.PI * 1.4;
        extraPosX = Math.sin(ang) * 2.2 * (1 - p);
        extraPosZ = (1 - easeOutCubic) * -4.2;
        extraRotY = (1 - easeOutCubic) * Math.PI * 4;
        extraRotZ = Math.sin(p * Math.PI) * 0.14;
        extraScale = 0.52 + 0.48 * easeOutBack;
        camFovOffset = Math.sin(p * Math.PI) * 8.5;
      } else if (st === 'capsule-lunar-eclipse') {
        // Zoom épico sobre el reverso lunar de @insommnia__ (180°), pausa brillante y vuelta heroica al frente!
        if (p < 0.50) {
          const sp = p / 0.50;
          const e = 1 - Math.pow(1 - sp, 3);
          extraRotY = Math.PI - Math.sin(sp * Math.PI) * 0.12;
          extraPosZ = 0.75 * Math.sin(sp * Math.PI * 0.85);
          extraScale = 0.62 + 0.44 * e;
          camFovOffset = -4.0 * Math.sin(sp * Math.PI);
        } else {
          if (!this.entrance.delayedAssemblyDone && this.activeCollection === 'capsules' && this.capsuleState.partAnim) {
            this.entrance.delayedAssemblyDone = true;
            this.triggerCapsuleAssembly(1.10);
          }
          const sp = (p - 0.50) / 0.50;
          const e = 1 - Math.pow(1 - sp, 3);
          extraRotY = Math.PI * (1 - e);
          extraRotX = Math.sin(sp * Math.PI) * 0.18;
          extraScale = 1.06 - 0.06 * e;
        }
      } else if (st === 'capsule-card-deal') {
        // Reparto de carta tarot coleccionista: entra inclinada boca abajo mostrando @insommnia__ y se voltea al frente!
        if (p < 0.46) {
          const sp = p / 0.46;
          const e = 1 - Math.pow(1 - sp, 3);
          extraPosX = (1 - e) * -3.6;
          extraPosY = (1 - e) * -1.8 + Math.sin(sp * Math.PI) * 0.35;
          extraPosZ = (1 - e) * -2.4;
          extraRotY = Math.PI + (1 - e) * 0.45;
          extraRotX = (1 - e) * 0.65;
          extraRotZ = (1 - e) * -0.42;
          extraScale = 0.58 + 0.42 * e;
        } else {
          if (!this.entrance.delayedAssemblyDone && this.activeCollection === 'capsules' && this.capsuleState.partAnim) {
            this.entrance.delayedAssemblyDone = true;
            this.triggerCapsuleAssembly(1.05);
          }
          const sp = (p - 0.46) / 0.54;
          const e = sp < 0.5 ? 4 * sp * sp * sp : 1 - Math.pow(-2 * sp + 2, 3) / 2;
          extraRotY = Math.PI * (1 - e);
          extraPosY = Math.sin(sp * Math.PI) * 0.28;
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.10;
        }
      } else if (st === 'capsule-laser-scan') {
        // Entrada biométrica de alta tecnología + giro rápido de inspección 360° mostrando el reverso!
        extraPosZ = (1 - easeOutCubic) * -3.2;
        extraRotY = (1 - easeOutCubic) * Math.PI * 2;
        extraScale = 0.68 + 0.32 * easeOutBack;
      } else if (st === 'holo-flip') {
        extraRotY = (1 - easeOutCubic) * Math.PI * 2;
        extraScale = 0.42 + 0.58 * easeOutBack;
      } else if (st === 'double-coin-spin') {
        // Giro de moneda imperial 720° mostrando el reverso grabado 2 veces!
        extraRotY = (1 - easeOutCubic) * Math.PI * 4;
        extraPosY = Math.sin(p * Math.PI) * 0.75;
        extraScale = 0.55 + 0.45 * easeOutBack;
      } else if (st === 'eclipse-reveal') {
        // Muestra primero el reverso grabado (180°) en misterio y luego gira dramáticamente revelando el MVP!
        if (p < 0.36) {
          const sp = p / 0.36;
          extraRotY = Math.PI;
          extraScale = 0.72 + 0.28 * (1 - Math.pow(1 - sp, 3));
        } else {
          const sp = (p - 0.36) / 0.64;
          const flipEase = 1 - Math.pow(1 - sp, 3);
          extraRotY = Math.PI * (1 - flipEase);
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.14;
        }
      } else if (st === 'meteor-slam') {
        // Caída meteoro desde arriba + golpe seco con sacudida de cámara!
        const slam = Math.min(1, p * 1.45);
        const slamEase = 1 - Math.pow(1 - slam, 4);
        extraPosY = (1 - slamEase) * 5.2;
        extraPosZ = (1 - slamEase) * 2.2;
        extraRotX = (1 - slamEase) * -0.95;
        extraScale = 1.45 - 0.45 * slamEase;
      } else if (st === 'royal-ascend') {
        // Ascenso majestuoso en espiral 360° desde abajo
        extraPosY = (1 - easeOutCubic) * -4.2;
        extraRotY = (1 - easeOutCubic) * Math.PI * 2;
        extraRotX = (1 - easeOutCubic) * 0.45;
        extraScale = 0.68 + 0.32 * easeOutBack;
      } else if (st === 'vortex-summon') {
        // Invocación en espiral orbital desde el fondo cósmico
        const ang = (1 - easeOutCubic) * Math.PI * 2.2;
        const rad = (1 - easeOutCubic) * 2.6;
        extraPosX = Math.cos(ang) * rad;
        extraPosY = Math.sin(ang) * rad * 0.55;
        extraPosZ = (1 - easeOutCubic) * -6.5;
        extraRotY = (1 - easeOutCubic) * Math.PI * 2;
        extraRotZ = (1 - easeOutCubic) * 0.55;
        extraScale = 0.25 + 0.75 * easeOutBack;
      } else if (st === 'tumble-flip') {
        // Vuelta acrobática 3D en X + Y mostrando laterales metálicos y reverso!
        extraRotX = (1 - easeOutCubic) * Math.PI * 2;
        extraRotY = (1 - easeOutCubic) * Math.PI * 2;
        extraScale = 0.45 + 0.55 * easeOutBack;
      } else if (st === 'dimensional-warp') {
        // Salto dimensional con distorsión de lente FOV
        extraPosZ = (1 - easeOutCubic) * -9.5;
        extraRotY = (1 - easeOutCubic) * -Math.PI;
        extraScale = 0.12 + 0.88 * easeOutBack;
        camFovOffset = Math.sin(p * Math.PI) * 14.0;
      } else if (st === 'pendulum-hero') {
        // Entrada heroica en perfil 3/4 mostrando el grosor 3D y remate frontal!
        if (p < 0.55) {
          const sp = p / 0.55;
          const e = 1 - Math.pow(1 - sp, 3);
          extraPosX = (1 - e) * -4.8;
          extraRotY = 0.95 * e;
          extraScale = 0.8 + 0.2 * e;
        } else {
          const sp = (p - 0.55) / 0.45;
          const e2 = 1 - Math.pow(1 - sp, 3);
          extraRotY = 0.95 * (1 - e2);
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.1;
        }
      } else if (st === 'divine-drop') {
        // Descenso celestial con rebote elástico y giro 360°
        const bounce = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 0.85;
        extraPosY = (1 - easeOutCubic) * 4.4 + bounce;
        extraRotY = (1 - easeOutCubic) * Math.PI * 2;
      } else if (st === 'prism-impact') {
        extraScale = 2.05 - 1.05 * easeOutBack;
      } else if (st === 'portal-reveal') {
        extraScale = 0.16 + 0.84 * easeOutBack;
        extraRotY = (1 - easeOutCubic) * -Math.PI;
      } else if (st === 'curtain-sweep') {
        extraPosX = (1 - easeOutCubic) * -4.2;
        extraRotY = (1 - easeOutCubic) * 0.85;
        extraScale = 0.82 + 0.18 * easeOutBack;
      }

      if (p >= 1) this.entrance.active = false;
    } else if (this.mvpTransition.active) {
      // Transición cinematográfica de 2 fases entre MVPs: muestra el reverso (@insommnia__), cambia al nuevo MVP detrás y revela el frente!
      this.mvpTransition.elapsed += realDt;
      const p = Math.min(1, this.mvpTransition.elapsed / Math.max(0.5, this.mvpTransition.duration));
      const mt = this.mvpTransition.style;
      const smooth = (u) => {
        const c = Math.max(0, Math.min(1, u));
        return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
      };

      // Intercambio invisible justo en el punto medio (180° mostrando el reverso!)
      if (p >= 0.48 && !this.mvpTransition.swapped) {
        this.mvpTransition.swapped = true;
        const cb = this.mvpTransition.onSwap;
        this.mvpTransition.onSwap = null;
        if (typeof cb === 'function') cb();
      }
      // Ensamblaje de piezas del nuevo MVP justo al iniciar el giro de vuelta al frente!
      if (p >= 0.64 && !this.mvpTransition.assemblyFired) {
        this.mvpTransition.assemblyFired = true;
        if (this.activeCollection === 'capsules' && this.capsuleState.partAnim) {
          this.triggerCapsuleAssembly(0.95);
        }
      }

      if (mt === 'tarot-flip') {
        // 0..0.34 gira 0->180° | 0.34..0.64 pausa luminosa en @insommnia__ | 0.64..1.0 revela nuevo MVP 180->360°!
        if (p < 0.34) {
          const e = smooth(p / 0.34);
          extraRotY = Math.PI * e;
          extraPosY = Math.sin(e * Math.PI) * 0.22;
          extraScale = 1.0 - 0.06 * Math.sin(e * Math.PI);
        } else if (p < 0.64) {
          const sp = (p - 0.34) / 0.30;
          extraRotY = Math.PI + Math.sin(sp * Math.PI) * 0.14;
          extraPosY = Math.sin(sp * Math.PI) * 0.16;
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.05;
        } else {
          const e = smooth((p - 0.64) / 0.36);
          extraRotY = Math.PI + Math.PI * e;
          extraPosY = Math.sin(e * Math.PI) * 0.22;
          extraScale = 1.0 + Math.sin(e * Math.PI) * 0.06;
        }
      } else if (mt === 'coin-swap') {
        // Giro de moneda coleccionista 360° con cámara lenta elegante justo al pasar por @insommnia__ (180°)!
        const slowMid = p - Math.sin(p * Math.PI * 2) * 0.095;
        extraRotY = slowMid * Math.PI * 2;
        extraPosY = Math.sin(p * Math.PI) * 0.36;
        extraScale = 1.0 - 0.08 * Math.sin(p * Math.PI * 2) + 0.06 * Math.sin(p * Math.PI);
      } else if (mt === 'orbit-swap') {
        // Arco orbital 3D: sale en curva mostrando @insommnia__ al centro y vuelve revelando al nuevo MVP!
        if (p < 0.35) {
          const e = smooth(p / 0.35);
          extraRotY = Math.PI * e;
          extraPosX = Math.sin(e * Math.PI) * 1.35;
          extraPosZ = -Math.sin(e * Math.PI) * 1.1;
          extraRotZ = Math.sin(e * Math.PI) * -0.10;
        } else if (p < 0.65) {
          const sp = (p - 0.35) / 0.30;
          extraRotY = Math.PI - Math.sin(sp * Math.PI) * 0.15;
          extraPosZ = Math.sin(sp * Math.PI) * 0.45;
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.06;
        } else {
          const e = smooth((p - 0.65) / 0.35);
          extraRotY = Math.PI + Math.PI * e;
          extraPosX = -Math.sin(e * Math.PI) * 1.35;
          extraPosZ = -Math.sin(e * Math.PI) * 1.1;
          extraRotZ = Math.sin(e * Math.PI) * 0.10;
        }
      } else if (mt === 'tumble-tarot') {
        // Giro diagonal 3D mostrando grosor metálico lateral + pausa en @insommnia__ + despliegue frontal!
        if (p < 0.36) {
          const e = smooth(p / 0.36);
          extraRotY = Math.PI * e;
          extraRotX = Math.sin(e * Math.PI) * 0.55;
          extraRotZ = Math.sin(e * Math.PI) * 0.18;
        } else if (p < 0.64) {
          const sp = (p - 0.36) / 0.28;
          extraRotY = Math.PI + Math.sin(sp * Math.PI) * 0.12;
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.05;
        } else {
          const e = smooth((p - 0.64) / 0.36);
          extraRotY = Math.PI + Math.PI * e;
          extraRotX = -Math.sin(e * Math.PI) * 0.55;
          extraRotZ = -Math.sin(e * Math.PI) * 0.18;
        }
      } else if (mt === 'pendulum-flip') {
        // 6. Péndulo Real 180°: se mece hacia la izquierda al girar a @insommnia__, pausa centrada y se mece a la derecha al revelar!
        if (p < 0.35) {
          const e = smooth(p / 0.35);
          extraRotY = Math.PI * e;
          extraPosX = -Math.sin(e * Math.PI) * 1.15;
          extraRotZ = Math.sin(e * Math.PI) * 0.20;
          extraPosY = Math.sin(e * Math.PI) * 0.22;
        } else if (p < 0.65) {
          const sp = (p - 0.35) / 0.30;
          extraRotY = Math.PI + Math.sin(sp * Math.PI) * 0.14;
          extraRotZ = Math.sin(sp * Math.PI * 2) * 0.04;
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.06;
        } else {
          const e = smooth((p - 0.65) / 0.35);
          extraRotY = Math.PI + Math.PI * e;
          extraPosX = Math.sin(e * Math.PI) * 1.15;
          extraRotZ = -Math.sin(e * Math.PI) * 0.20;
          extraPosY = Math.sin(e * Math.PI) * 0.22;
        }
      } else if (mt === 'zoom-tarot') {
        // 7. Zoom Tarot Cinematográfico: acerca el retrato vitral de @insommnia__ a cámara y vuelve suave revelando al nuevo MVP!
        if (p < 0.34) {
          const e = smooth(p / 0.34);
          extraRotY = Math.PI * e;
          extraPosZ = 0.95 * e;
          extraScale = 1.0 + 0.08 * e;
          camFovOffset = -4.5 * e;
        } else if (p < 0.66) {
          const sp = (p - 0.34) / 0.32;
          extraRotY = Math.PI - Math.sin(sp * Math.PI) * 0.16;
          extraPosZ = 0.95 + Math.sin(sp * Math.PI) * 0.25;
          extraScale = 1.08 + Math.sin(sp * Math.PI) * 0.04;
          camFovOffset = -4.5;
        } else {
          const e = smooth((p - 0.66) / 0.34);
          extraRotY = Math.PI + Math.PI * e;
          extraPosZ = 0.95 * (1 - e);
          extraScale = 1.08 - 0.08 * e;
          camFovOffset = -4.5 * (1 - e);
        }
      } else if (mt === 'spiral-vortex') {
        // 8. Espiral Cósmica 540°: espiral profunda en Z con doble pase de reverso @insommnia__ y freno suave al centro!
        const slowMid = p - Math.sin(p * Math.PI * 2) * 0.085;
        extraRotY = slowMid * Math.PI * 4;
        extraPosZ = -Math.sin(p * Math.PI) * 1.65;
        extraPosX = Math.sin(p * Math.PI * 2) * 0.72;
        extraPosY = Math.sin(p * Math.PI) * 0.32;
        extraRotZ = Math.sin(p * Math.PI * 2) * 0.14;
        extraScale = 1.0 - 0.12 * Math.sin(p * Math.PI);
        camFovOffset = Math.sin(p * Math.PI) * 7.5;
      } else if (mt === 'curtain-flip') {
        // 9. Cortina Lateral + Reverso: se inclina hacia la izquierda girando a @insommnia__, cruza al centro y abre al nuevo MVP!
        if (p < 0.35) {
          const e = smooth(p / 0.35);
          extraRotY = Math.PI * e;
          extraPosX = -1.65 * Math.sin(e * Math.PI * 0.85);
          extraPosZ = -0.65 * Math.sin(e * Math.PI);
          extraRotX = 0.16 * Math.sin(e * Math.PI);
        } else if (p < 0.65) {
          const sp = (p - 0.35) / 0.30;
          extraRotY = Math.PI + Math.sin(sp * Math.PI) * 0.12;
          extraPosX = -0.65 * (1 - smooth(sp));
          extraScale = 1.0 + Math.sin(sp * Math.PI) * 0.06;
        } else {
          const e = smooth((p - 0.65) / 0.35);
          extraRotY = Math.PI + Math.PI * e;
          extraPosX = 1.45 * Math.sin(e * Math.PI);
          extraRotZ = -0.10 * Math.sin(e * Math.PI);
        }
      } else if (mt === 'royal-levitate') {
        // 10. Levitación Real + Giro Halo: asciende majestuoso, gira 180° en lo alto mostrando @insommnia__ y desciende armando el nuevo MVP!
        if (p < 0.34) {
          const e = smooth(p / 0.34);
          extraPosY = 0.72 * e;
          extraRotY = Math.PI * e;
          extraRotX = -0.18 * Math.sin(e * Math.PI);
          extraScale = 1.0 + 0.06 * e;
        } else if (p < 0.66) {
          const sp = (p - 0.34) / 0.32;
          extraPosY = 0.72 + Math.sin(sp * Math.PI) * 0.16;
          extraRotY = Math.PI + Math.sin(sp * Math.PI) * 0.16;
          extraScale = 1.06 + Math.sin(sp * Math.PI) * 0.04;
        } else {
          const e = smooth((p - 0.66) / 0.34);
          extraPosY = 0.72 * (1 - e);
          extraRotY = Math.PI + Math.PI * e;
          extraRotX = 0.14 * Math.sin(e * Math.PI);
          extraScale = 1.06 - 0.06 * e;
        }
      } else {
        // vault-slide: desciende al voltearse al reverso @insommnia__ y asciende al frente con brillo!
        if (p < 0.35) {
          const e = smooth(p / 0.35);
          extraRotY = Math.PI * e;
          extraPosY = -0.45 * e;
          extraScale = 1.0 - 0.08 * e;
        } else if (p < 0.65) {
          const sp = (p - 0.35) / 0.30;
          extraRotY = Math.PI + Math.sin(sp * Math.PI) * 0.14;
          extraPosY = -0.45 + 0.45 * smooth(sp);
          extraScale = 0.92 + 0.12 * smooth(sp);
        } else {
          const e = smooth((p - 0.65) / 0.35);
          extraRotY = Math.PI + Math.PI * e;
          extraPosY = Math.sin(e * Math.PI) * 0.28;
          extraScale = 1.04 - 0.04 * e;
        }
      }

      if (p >= 1) {
        this.mvpTransition.active = false;
      }
    }

    // MODO TECNO / RAVE COREOGRAFÍA DINÁMICA DE 6 MOVIMIENTOS (NUNCA ABURRIDO, LOCURA EN LOS DROPS!)
    let raveScaleX = 1.0;
    let raveScaleY = 1.0;
    let raveScaleZ = 1.0;
    let ravePosX = 0;
    let ravePosY = 0;
    let raveRotX = 0;
    let raveRotY = 0;
    let raveRotZ = 0;
    if (this.technoMode && this.raveGroup) {
      const bass = Math.max(0, Math.min(1, Number(this.raveEnergy?.bass || 0)));
      const mid = Math.max(0, Math.min(1, Number(this.raveEnergy?.mid || 0)));
      const high = Math.max(0, Math.min(1, Number(this.raveEnergy?.high || 0)));
      const beat = Math.max(0, Math.min(1, Number(this.raveEnergy?.beat || 0)));
      const snare = Math.max(0, Math.min(1, Number(this.raveEnergy?.snare || 0)));
      const hard = Math.max(0, Math.min(1, Number(this.raveEnergy?.hard || 0)));
      const crazy = Math.max(0, Math.min(1, Number(this.raveEnergy?.crazy || 0)));
      const beatCount = Number(this.raveEnergy?.beatCount || 0);
      const tRave = this.t;

      // Contraste limpio en 3 niveles (Sutil -> Groove -> ¡EXPLOSIÓN HARD!) sin saturar!
      if (beatCount !== this.lastRaveBeatCount) {
        this.lastRaveBeatCount = beatCount;
        const switchEvery = crazy >= 0.50 ? 6 : 8;
        if (beatCount % switchEvery === 0) {
          if (crazy >= 0.50) {
            // En picos CRAZY elegir un movimiento potente diferente al anterior
            const crazyMoves = [1, 2, 3, 5].filter((m) => m !== this.raveMoveIndex);
            this.raveMoveIndex = crazyMoves[Math.floor(Math.random() * crazyMoves.length)];
          } else if (hard >= 0.55) {
            const hardMoves = [1, 4, 2].filter((m) => m !== this.raveMoveIndex);
            this.raveMoveIndex = hardMoves[beatCount % hardMoves.length];
          } else if (hard >= 0.22) {
            // Groove medio limpio: alternar entre bounce suave (0) y péndulo elegante (4)
            this.raveMoveIndex = (beatCount / switchEvery) % 2 === 0 ? 0 : 4;
          } else {
            // Partes tranquilas/intro: SIEMPRE groove sutil (0) para crear tensión antes del drop!
            this.raveMoveIndex = 0;
          }
        }

        // Fuerza del salto escalada claramente: sutil en normal -> MEDIO en groove -> ¡BRUTAL EN HARD DROP!
        const canTrick = !this.entrance.active && !this.mvpTransition.active;
        if (crazy >= 0.55 || hard >= 0.65) {
          this.raveJumpVel = 4.9 + Math.max(hard, crazy) * 2.5;
          // Trucos espaciados (cada 6–8 golpes en pico, nunca spam!) para que cada giro tenga impacto de fuerza!
          if (canTrick && !this.raveTrick.active) {
            if (this.raveMoveIndex === 2 && beatCount % 4 === 0) {
              this.raveTrick = { active: true, type: 'whip', dir: beatCount % 8 === 0 ? 1 : -1, elapsed: 0, duration: 0.44 };
            } else if (this.raveMoveIndex === 5 && beatCount % 6 === 0) {
              this.raveTrick = { active: true, type: 'tornado', dir: beatCount % 12 === 0 ? 1 : -1, elapsed: 0, duration: 0.64 };
              this.triggerRaveDropBurst();
            } else if (this.raveMoveIndex === 1 && beatCount % 4 === 0) {
              this.raveTrick = { active: true, type: 'headbang', dir: 1, elapsed: 0, duration: 0.34 };
            }
          }
        } else if (hard >= 0.25) {
          // Groove medio: rebote limpio y contenido
          this.raveJumpVel = 2.15 + bass * 0.95;
        } else {
          // Parte tranquila/subida: pulso muy sutil (construye contraste para el drop!)
          this.raveJumpVel = 1.05 + bass * 0.55;
        }
      }

      // Física de salto elástico rápido sincronizado al BPM
      this.raveJumpVel -= (17.0 + Math.max(hard, crazy) * 9.5) * realDt;
      this.raveJumpY += this.raveJumpVel * realDt;
      if (this.raveJumpY < 0) {
        this.raveJumpY = 0;
        this.raveJumpVel = 0;
      }

      // Actualizar truco acrobático activo (easing exponencial súper snappy que SIEMPRE termina en 0° de frente!)
      let trickRotX = 0;
      let trickRotY = 0;
      let trickRotZ = 0;
      let trickScale = 0;
      if (this.raveTrick.active) {
        this.raveTrick.elapsed += realDt;
        const p = Math.min(1, this.raveTrick.elapsed / this.raveTrick.duration);
        const easeOut = 1 - Math.pow(1 - p, 3);
        if (this.raveTrick.type === 'whip') {
          trickRotY = easeOut * Math.PI * 2 * this.raveTrick.dir;
          trickRotZ = Math.sin(p * Math.PI) * 0.12 * this.raveTrick.dir;
          trickScale = Math.sin(p * Math.PI) * 0.06;
        } else if (this.raveTrick.type === 'tornado') {
          trickRotY = easeOut * Math.PI * 2 * this.raveTrick.dir;
          trickRotX = Math.sin(p * Math.PI) * 0.50;
          trickRotZ = Math.sin(p * Math.PI * 2) * 0.16 * this.raveTrick.dir;
          trickScale = Math.sin(p * Math.PI) * 0.09;
        } else if (this.raveTrick.type === 'headbang') {
          trickRotX = -Math.sin(p * Math.PI) * 0.34;
          trickScale = Math.sin(p * Math.PI) * 0.065;
        }
        if (p >= 1) this.raveTrick.active = false;
      }

      const targetDir = beatCount % 2 === 0 ? 1 : -1;
      this.raveDanceDir += (targetDir - this.raveDanceDir) * Math.min(1, realDt * 12.0);

      // Energía visual escalada por contraste: luces suaves en calma, explosión DMX en drops!
      const power = Math.max(hard, crazy);
      const hueA = (tRave * (0.14 + hard * 0.26 + crazy * 0.42)) % 1.0;
      const hueB = (hueA + 0.42 + crazy * 0.12) % 1.0;
      const colA = new THREE.Color().setHSL(hueA, 1.0, 0.52);
      const colB = new THREE.Color().setHSL(hueB, 1.0, 0.52);

      this.raveLightL.color.copy(colA);
      this.raveLightL.intensity = 1.8 + bass * (3.2 + power * 4.8) + beat * (1.8 + power * 5.2);
      this.raveLightL.position.x = -4.2 + Math.sin(tRave * (2.2 + power * 5.2)) * 2.1;
      this.raveLightL.position.y = 2.4 + Math.cos(tRave * (1.8 + power * 4.4)) * 1.9;

      this.raveLightR.color.copy(colB);
      this.raveLightR.intensity = 1.8 + mid * (3.0 + power * 4.6) + beat * (1.6 + power * 5.0);
      this.raveLightR.position.x = 4.2 + Math.cos(tRave * (2.0 + power * 5.2)) * 2.1;
      this.raveLightR.position.y = -2.0 + Math.sin(tRave * (1.9 + power * 4.4)) * 1.9;

      const strobeFreq = 26.0 + power * 36.0;
      const strobeGate = Math.sin(tRave * strobeFreq) > 0.35 ? 1.0 : 0.0;
      this.raveStrobeLight.intensity = (power > 0.55 && beat > 0.52)
        ? ((2.2 + crazy * 4.4) * beat * (0.25 + 0.75 * strobeGate))
        : 0.12;
      this.raveStrobeLight.color.copy(strobeGate > 0.5 && crazy > 0.5 ? new THREE.Color('#ffffff') : colA);

      for (let i = 0; i < this.raveLaserBeams.length; i++) {
        const b = this.raveLaserBeams[i];
        const cfg = b.userData;
        const speedBoost = 0.65 + hard * 0.95 + crazy * 1.45;
        const chaserSnap = crazy > 0.45 ? Math.sin(tRave * 13.0 + i * 1.3) * 0.22 * crazy : 0;
        const sweep = Math.sin(tRave * cfg.speed * speedBoost + cfg.phase) * (cfg.amp * (0.75 + power * 0.55))
          + Math.sin(tRave * 7.8 + i) * beat * (0.06 + power * 0.30)
          + chaserSnap;
        b.rotation.z = cfg.baseAngle + sweep;
        b.scale.x = 0.58 + bass * 0.65 + power * 0.72;
        b.material.uniforms.uTime.value = tRave * (0.8 + power * 1.2);
        const chaserBlink = crazy > 0.55 ? (0.50 + 0.50 * Math.sin(tRave * 22.0 + i * 2.1)) : 1.0;
        b.material.uniforms.uOpacity.value = (0.26 + bass * 0.30 + beat * (0.14 + power * 0.45)) * chaserBlink;
        b.material.uniforms.uColor.value.copy(i % 2 === 0 ? colA : colB);
      }

      // HALO / ARO: respira suave en calma, explota y gira rápido en drops HARD!
      this.raveRingUniforms.uTime.value = tRave * (0.7 + power * 1.6);
      this.raveRingUniforms.uBass.value = bass * (0.55 + power * 0.45);
      this.raveRingUniforms.uBeat.value = beat * (0.45 + power * 0.55);
      this.raveRingUniforms.uColorA.value.copy(colA);
      this.raveRingUniforms.uColorB.value.copy(colB);
      if (this.raveRingMesh) {
        const haloScale = 0.80 + bass * (0.14 + power * 0.18) + beat * (0.10 + power * 0.32);
        this.raveRingMesh.scale.setScalar(haloScale);
        this.raveRingMesh.rotation.z += realDt * (0.45 + bass * 0.8 + power * 4.4) * (this.raveMoveIndex === 3 ? -1 : 1);
      }

      // Animación interna de Placas y Cápsulas escalada por fuerza
      if (this.activeHoloMat) {
        this.activeHoloMat.uniforms.uStrength.value = Math.min(0.72, 0.24 + bass * 0.18 + beat * (0.10 + power * 0.26));
      }
      if (this.activeCollection === 'capsules' && this.activeCapsuleEntry?.partsMap) {
        const pm = this.activeCapsuleEntry.partsMap;
        if (pm.Part_Ring) {
          pm.Part_Ring.rotation.z += realDt * (1.2 + bass * 2.2 + power * 6.5);
          const rPulse = 1.0 + beat * (0.02 + power * 0.08);
          pm.Part_Ring.scale.set(rPulse, rPulse, 1.0);
        }
        const wingKick = beat * (0.06 + power * 0.30);
        if (pm.Part_Wing_L) pm.Part_Wing_L.rotation.y = Math.max(0.05, wingKick);
        if (pm.Part_Wing_R) pm.Part_Wing_R.rotation.y = -Math.max(0.05, wingKick);
      }

      // Fondo RAVE MUY OSCURO (casi negro puro en calma, flashes de neón cuando golpea el drop!)
      this.scene.background.setRGB(
        0.004 + colB.r * (0.006 + beat * power * 0.055),
        0.004 + colA.g * (0.005 + bass * power * 0.035),
        0.012 + colA.b * (0.010 + beat * power * 0.060)
      );

      // =========================================================================
      // MOVIMIENTOS CON CONTRASTE REAL: SUTIL EN CALMA -> POTENTE EN HARD DROPS!
      // =========================================================================
      const hardBlend = Math.max(0, Math.min(1, (power - 0.38) / 0.45));
      const baseJump = Math.min(0.42, this.raveJumpY * (0.38 + hardBlend * 0.48)) - (0.04 + hardBlend * 0.12);
      const doubleBounce = Math.abs(Math.sin(tRave * 14.0)) * (0.11 * crazy);

      if (this.raveMoveIndex === 0) {
        // 0: SUTIL / GROOVE LIMPIO (elegante en partes suaves, firme al subir el bajo)
        ravePosY = baseJump;
        raveRotX = -beat * (0.035 + hardBlend * 0.09);
        raveRotZ = this.raveDanceDir * beat * (0.015 + hardBlend * 0.035);
      } else if (this.raveMoveIndex === 1) {
        // 1: HEAVY HEADBANG (golpe fuerte de fuerza hacia adelante en cada bombo del drop!)
        ravePosY = Math.min(0.28, baseJump + doubleBounce * 0.7);
        raveRotX = -beat * (0.12 + hardBlend * 0.16) + snare * 0.07 * hardBlend;
        raveRotZ = this.raveDanceDir * beat * (0.03 + hardBlend * 0.04);
      } else if (this.raveMoveIndex === 2) {
        // 2: TECHNO WHIP-SPIN (limpio y potente entre giros 360°!)
        ravePosY = baseJump;
        raveRotX = -beat * (0.08 + hardBlend * 0.08);
        raveRotZ = this.raveDanceDir * beat * (0.03 + hardBlend * 0.045);
      } else if (this.raveMoveIndex === 3) {
        // 3: BASS QUAKE / IMPACTO (solo tiembla EN EL GOLPE DEL BOMBO/CAJA -> sensación de impacto pesado, no ruido continuo!)
        const hitImpulse = Math.pow(Math.max(beat, snare * 0.85), 1.8) * (0.25 + hardBlend * 0.75);
        ravePosX = Math.sin(tRave * 44.0) * 0.10 * hitImpulse;
        ravePosY = baseJump + Math.cos(tRave * 38.0) * 0.06 * hitImpulse;
        raveRotZ = this.raveDanceDir * (0.04 + hitImpulse * 0.11);
        raveRotX = -hitImpulse * 0.16;
      } else if (this.raveMoveIndex === 4) {
        // 4: PENDULUM SWING (balanceo rítmico sutil en groove medio, más amplio en drops)
        const swingAmt = 0.055 + hardBlend * 0.085;
        ravePosX = Math.sin(tRave * (4.2 + hardBlend * 2.2)) * swingAmt;
        ravePosY = baseJump;
        raveRotZ = -Math.sin(tRave * (4.2 + hardBlend * 2.2)) * (0.045 + hardBlend * 0.075);
        raveRotX = -beat * (0.05 + hardBlend * 0.07);
      } else {
        // 5: HYPER TORNADO DROP (máxima fuerza en el clímax de la canción!)
        ravePosY = Math.min(0.28, baseJump + doubleBounce * 0.65);
        raveRotX = -beat * (0.14 + hardBlend * 0.10);
        raveRotZ = this.raveDanceDir * (beat * 0.08 + snare * 0.05);
      }

      raveRotX += trickRotX;
      raveRotY += trickRotY;
      raveRotZ += trickRotZ;

      // Squash & stretch proporcional a la fuerza (casi imperceptible en suave, golpe pesado en hard drop!)
      const pulse = bass * (0.018 + hardBlend * 0.062) + beat * (0.015 + hardBlend * 0.075) + trickScale;
      const airStretch = Math.min(0.07, this.raveJumpY * (0.04 + hardBlend * 0.06));
      raveScaleX = 1.0 + pulse - airStretch * 0.35;
      raveScaleY = 1.0 + pulse + airStretch;
      raveScaleZ = 1.0 + pulse;

      const fovScale = this.fullscreenPure ? 0.42 : 0.95;
      camFovOffset -= beat * (0.35 + hardBlend * 2.35) * fovScale;
      this.bloomImpulse = Math.max(this.bloomImpulse, 0.02 + beat * (0.03 + hardBlend * 0.16));

      this.raveBurstCooldown = Math.max(0, this.raveBurstCooldown - realDt);
      if (power > 0.62 && beat > 0.80 && this.raveBurstCooldown <= 0) {
        this.raveBurstCooldown = crazy > 0.55 ? 1.1 : 2.0;
        this.triggerRaveDropBurst();
      }
    }

    // Sacudida sutil de cámara y FOV dinámico durante impactos
    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0.003) {
      shakeX = (Math.random() - 0.5) * this.cameraShake;
      shakeY = (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake *= Math.pow(0.08, dt);
    }
    this.camera.position.set(shakeX, shakeY, this.baseCamZ);
    const targetFov = 34 + camFovOffset;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    // Giro suave al reverso artístico (@insommnia__): manual desde Studio O automático cada ~16s en modo Cápsulas (nunca en modo Podio!)
    let targetBackFlip = 0;
    if (this.activeCollection === 'capsules' && !this.podiumMode) {
      if (this.manualBackFlip) {
        targetBackFlip = Math.PI;
      } else if (this.capsuleState.autoFlip && !this.entrance.active && !this.mvpTransition.active && !this.pointerActive) {
        // Reverso un poco menos tiempo (2,8 s cada 18 s, antes 4,2 s cada 16 s) para que se vean más los donadores/MVP
        const flipCycle = this.t % 18.0;
        if (flipCycle > 12.4 && flipCycle < 15.2) {
          targetBackFlip = Math.PI;
        }
      }
    }
    this.backFlipAngle += (targetBackFlip - this.backFlipAngle) * Math.min(1, realDt * 5.2);

    const baseS = Number(this.currentRenderState?.config?.plaqueScale ?? 1.0);
    // En Modo Tecno, anular el vaivén horizontal lento (`currentRy` idle) para que SIEMPRE mire de frente entre movimientos!
    const idleRyFactor = this.technoMode && !this.pointerActive ? 0.15 : 1.0;
    this.plaquePivot.rotation.set(
      this.currentRx + extraRotX + raveRotX,
      this.currentRy * idleRyFactor + extraRotY + raveRotY + this.backFlipAngle,
      extraRotZ + raveRotZ
    );
    this.plaquePivot.position.set(extraPosX + ravePosX, -0.06 + floatY + extraPosY + ravePosY, extraPosZ);
    this.plaquePivot.scale.set(
      baseS * extraScale * raveScaleX,
      baseS * extraScale * raveScaleY,
      baseS * extraScale * raveScaleZ
    );
    this.updateCapsuleArticulation(dt, realDt);
    this.updatePodiumAnimation(realDt);
    this.plaquePivot.updateMatrixWorld(true);
    this.updateRotoscopeClipPlanes();

    // Ocultar capa frontal (letras/avatar/destellos) cuando el emblema muestra su reverso 180° para 0 sangrado trasero!
    const frontFacing = Math.cos(this.plaquePivot.rotation.y) * Math.cos(this.plaquePivot.rotation.x);
    if (!this.podiumMode) {
      this.dynamicLayer.visible = frontFacing > -0.02;
    }
    const frontVis = Math.max(0, Math.min(1, (frontFacing - 0.08) / 0.25));

    this.sweepLight.position.x = Math.sin(this.t * 1.35) * 4.2;
    this.sweepLight.position.y = Math.cos(this.t * 0.9) * 0.7 - 0.1;

    this.auraUniforms.uTime.value = this.t;
    this.smokeUniforms.uTime.value = this.t;
    this.smokeUniforms.uBurst.value = this.auraUniforms.uBurst.value;
    this.ambientUniforms.uTime.value = this.t;
    if (this.auraUniforms.uBurst.value > 0) {
      this.auraUniforms.uBurst.value = Math.max(0, this.auraUniforms.uBurst.value - dt * 1.3);
    }

    if (this.activeHoloMat) {
      this.activeHoloMat.uniforms.uTime.value = this.t;
      this.activeHoloMat.uniforms.uTilt.value.set(this.currentRx, this.currentRy);
    }

    this.textHoloUniforms.uTime.value = this.t;
    this.textHoloUniforms.uTilt.value.set(this.currentRx, this.currentRy);

    for (const sh of this.orbitShards) {
      const d = sh.userData;
      const a = d.angle + this.t * 0.4;
      sh.position.set(
        Math.cos(a) * d.rx,
        Math.sin(a) * d.ry + Math.sin(this.t * 2.0 + d.phase) * 0.11,
        d.z + Math.sin(a) * 0.22
      );
      sh.rotation.y = this.t * 1.8 + d.phase;
      sh.rotation.x = Math.sin(this.t + d.phase) * 0.35;
    }

    // Destellos ópticos cinematográficos: aparecen orgánicamente solo en picos de inclinación especular!
    const gL = Math.pow(Math.max(0, Math.min(1, (-this.currentRy + 0.08) / 0.34)), 2.2);
    const gR = Math.pow(Math.max(0, Math.min(1, (this.currentRy + 0.08) / 0.34)), 2.2);
    const fScale = 0.92 * this.vfxIntensity;

    this.flareTL.userData.uniforms.uTime.value = this.t;
    this.flareTL.userData.uniforms.uIntensity.value = gL * 0.92 * this.vfxIntensity * frontVis;
    this.flareTL.scale.setScalar((0.55 + gL * 0.65) * fScale);

    this.flareTR.userData.uniforms.uTime.value = this.t;
    this.flareTR.userData.uniforms.uIntensity.value = gR * 0.85 * this.vfxIntensity * frontVis;
    this.flareTR.scale.setScalar((0.50 + gR * 0.60) * fScale);

    this.flareBR.userData.uniforms.uTime.value = this.t;
    this.flareBR.userData.uniforms.uIntensity.value = gR * 0.88 * this.vfxIntensity * frontVis;
    this.flareBR.scale.setScalar((0.52 + gR * 0.62) * fScale);

    if (this.burstLife > 0) {
      this.burstLife = Math.max(0, this.burstLife - dt * 0.65);
      for (let i = 0; i < this.burstCount; i++) {
        this.burstPositions[i * 3] += this.burstVelocities[i * 3] * dt;
        this.burstPositions[i * 3 + 1] += this.burstVelocities[i * 3 + 1] * dt;
        this.burstPositions[i * 3 + 2] += this.burstVelocities[i * 3 + 2] * dt;
        this.burstVelocities[i * 3 + 1] -= 3.1 * dt;
        this.burstVelocities[i * 3] *= 0.985;
      }
      this.burstPoints.geometry.attributes.position.needsUpdate = true;
      this.burstPoints.material.opacity = this.burstLife;
    }

    this.bloomImpulse *= 0.90;
    this.bloomPass.strength = Math.min(0.28, this.baseBloom + this.bloomImpulse);

    this.composer.render();
  }
}
