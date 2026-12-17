/**
 * ============================================================================
 * MOTOR DE PLACAS MVP 3D + SOPORTE DE PLACAS PNG PERSONALIZADAS (TIERS 1–10)
 * ============================================================================
 */

export const TIERS = [
  { id: 1, min: 1, max: 4, name: 'OBSIDIANA RUBÍ', short: 'Nv. 1–4', primary: '#ff3b6b', secondary: '#991b3b', glow: 'rgba(255, 59, 107, 0.45)', edgeColor: '#9f3a52', holoStrength: 0.14, glintStrength: 0.25, stars: 1, particleCount: 45 },
  { id: 2, min: 5, max: 9, name: 'ACERO COBALTO', short: 'Nv. 5–9', primary: '#38bdf8', secondary: '#1d4ed8', glow: 'rgba(56, 189, 248, 0.5)', edgeColor: '#4c88c4', holoStrength: 0.22, glintStrength: 0.38, stars: 2, particleCount: 55 },
  { id: 3, min: 10, max: 14, name: 'ESMERALDA CRISTAL', short: 'Nv. 10–14', primary: '#10b981', secondary: '#06b6d4', glow: 'rgba(16, 185, 129, 0.55)', edgeColor: '#2ea58e', holoStrength: 0.30, glintStrength: 0.50, stars: 2, particleCount: 68 },
  { id: 4, min: 15, max: 19, name: 'AMATISTA REAL', short: 'Nv. 15–19', primary: '#c084fc', secondary: '#ec4899', glow: 'rgba(192, 132, 252, 0.58)', edgeColor: '#9c68d9', holoStrength: 0.38, glintStrength: 0.62, stars: 3, particleCount: 80 },
  { id: 5, min: 20, max: 24, name: 'ORO IMPERIAL', short: 'Nv. 20–24', primary: '#fbbf24', secondary: '#ea580c', glow: 'rgba(251, 191, 36, 0.65)', edgeColor: '#d9a13b', holoStrength: 0.46, glintStrength: 0.72, stars: 3, particleCount: 95 },
  { id: 6, min: 25, max: 29, name: 'PLATINO ESTELAR', short: 'Nv. 25–29', primary: '#e2e8f0', secondary: '#38bdf8', glow: 'rgba(226, 232, 240, 0.65)', edgeColor: '#b7c9dc', holoStrength: 0.56, glintStrength: 0.82, stars: 4, particleCount: 110 },
  { id: 7, min: 30, max: 34, name: 'DIAMANTE MVP', short: 'Nv. 30–34', primary: '#67e8f9', secondary: '#818cf8', glow: 'rgba(103, 232, 249, 0.72)', edgeColor: '#88d4f2', holoStrength: 0.68, glintStrength: 0.90, stars: 4, particleCount: 125 },
  { id: 8, min: 35, max: 39, name: 'SOLAR OBSIDIANA MVP', short: 'Nv. 35–39', primary: '#ffd166', secondary: '#ff2e63', glow: 'rgba(255, 209, 102, 0.78)', edgeColor: '#e5a454', holoStrength: 0.78, glintStrength: 0.94, stars: 5, particleCount: 140 },
  { id: 9, min: 40, max: 44, name: 'ESPECTRO CÓSMICO MVP', short: 'Nv. 40–44', primary: '#e879f9', secondary: '#22d3ee', glow: 'rgba(232, 121, 249, 0.84)', edgeColor: '#c3a4f7', holoStrength: 0.88, glintStrength: 0.98, stars: 5, particleCount: 160 },
  { id: 10, min: 45, max: 50, name: 'HOLOGRÁFICO SUPREMO', short: 'Nv. 45–50', primary: '#ffffff', secondary: '#ffd166', glow: 'rgba(130, 238, 255, 0.92)', edgeColor: '#e6f3ff', holoStrength: 1.0, glintStrength: 1.0, stars: 5, isMythic: true, particleCount: 195 }
];

export function getTierForLevel(level) {
  const n = Math.max(1, Math.min(50, Number(level) || 1));
  return TIERS.find((t) => n >= t.min && n <= t.max) || TIERS[0];
}

/**
 * Busca si existe una placa PNG subida para este tier (o cae al tier inferior más cercano si el usuario subió solo 5 placas).
 */
export function resolveCustomPlaqueUrl(tierId, customPlaques = {}) {
  if (!customPlaques || typeof customPlaques !== 'object') return '';
  if (customPlaques[String(tierId)]) return customPlaques[String(tierId)];
  // Fallback inteligente hacia abajo (ej. si subió solo Tier 1, 3, 5, 7, 10)
  for (let t = tierId - 1; t >= 1; t--) {
    if (customPlaques[String(t)]) return customPlaques[String(t)];
  }
  return '';
}

/**
 * Recorta automáticamente un fondo negro puro (desde bordes con flood-fill + suavizado)
 * para convertir imágenes generadas por IA (Midjourney/Flux/Gemini/ComfyUI) en PNG transparentes limpios.
 */
export function removeBlackBackgroundToPng(file, threshold = 26) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagen no válida.'));
      img.onload = () => {
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const isNearBlack = (idx) => {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          return Math.max(r, g, b) <= threshold;
        };

        const enqueueIfBlack = (x, y) => {
          const p = y * w + x;
          if (visited[p]) return;
          if (isNearBlack(p * 4)) {
            visited[p] = 1;
            queue[tail++] = p;
          }
        };

        // Semillas desde los 4 bordes de la imagen (preserva negros internos del nameplate!)
        for (let x = 0; x < w; x++) {
          enqueueIfBlack(x, 0);
          enqueueIfBlack(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueueIfBlack(0, y);
          enqueueIfBlack(w - 1, y);
        }

        while (head < tail) {
          const p = queue[head++];
          const x = p % w;
          const y = (p - x) / w;
          data[p * 4 + 3] = 0; // transparente

          if (x > 0) enqueueIfBlack(x - 1, y);
          if (x < w - 1) enqueueIfBlack(x + 1, y);
          if (y > 0) enqueueIfBlack(x, y - 1);
          if (y < h - 1) enqueueIfBlack(x, y + 1);
        }

        // Suavizado ligero de borde (1px feather para quitar halo oscuro)
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            if (visited[p]) continue;
            const touchesBg = visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
            if (touchesBg) {
              const idx = p * 4;
              const lum = Math.max(data[idx], data[idx + 1], data[idx + 2]);
              if (lum < threshold + 28) {
                data[idx + 3] = Math.round(((lum - threshold) / 28) * 255);
              }
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

export class FanClubSound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  playVoiceWake() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880.0]; // D5 -> A5 (ding rápido estilo Alexa)
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.001, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.18);
    });
  }

  playVoiceConfirm() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 987.77, 1318.5]; // E5 -> B5 -> E6
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      gain.gain.setValueAtTime(0.001, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.05 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.16);
    });
  }

  playLevelUp(level = 1) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const isMythic = level >= 45;
    const isMvp = level >= 30;
    const isMid = level >= 15;

    const notes = isMythic
      ? [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
      : isMvp
        ? [440.0, 554.37, 659.25, 880.0, 1108.73, 1318.51]
        : isMid
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
          : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const start = now + i * (isMythic ? 0.075 : 0.085);
      const dur = i === notes.length - 1 ? 0.95 : 0.28;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === notes.length - 1 ? 'triangle' : isMvp ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(isMythic ? 0.22 : 0.18, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    });

    if (isMvp) {
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.45);
      subGain.gain.setValueAtTime(0.24, now);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      sub.connect(subGain);
      subGain.connect(this.ctx.destination);
      sub.start(now);
      sub.stop(now + 0.52);
    }
  }
}

export class StageFXCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.motes = [];
    this.sparks = [];
    this.rings = [];
    this.enabled = true;
    this.resize();
    this.seedAmbientMotes();
    window.addEventListener('resize', () => this.resize());
    this.loop();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  seedAmbientMotes() {
    this.motes = Array.from({ length: 44 }, () => ({
      x: Math.random() * this.w,
      y: Math.random() * this.h,
      r: 0.9 + Math.random() * 2.6,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -0.12 - Math.random() * 0.28,
      alpha: 0.14 + Math.random() * 0.44,
      phase: Math.random() * Math.PI * 2
    }));
  }

  burst(tier, accentOverride = '') {
    if (!this.enabled) return;
    const cx = this.w / 2;
    const cy = this.h / 2;

    const palette = tier.isMythic
      ? ['#67e8f9', '#f472b6', '#ffd166', '#a78bfa', '#ffffff', '#34d399']
      : [accentOverride || tier.primary, tier.secondary, '#ffffff', '#ffd166'];

    this.rings.push({
      x: cx,
      y: cy,
      r: 48,
      maxR: Math.max(this.w, this.h) * 0.52,
      color: accentOverride || tier.primary,
      alpha: 0.72,
      width: tier.isMythic ? 6 : 4
    });

    const count = tier.particleCount || 85;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.8 + Math.random() * (tier.isMythic ? 14 : 10);
      this.sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (1.5 + Math.random() * 3.5),
        size: 3 + Math.random() * 7,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 1,
        decay: 0.007 + Math.random() * 0.009,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        kind: i % 4 === 0 ? 'star' : i % 2 === 0 ? 'diamond' : 'circle'
      });
    }
  }

  drawStar4(x, y, size) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.quadraticCurveTo(x, y, x + size, y);
    ctx.quadraticCurveTo(x, y, x, y + size);
    ctx.quadraticCurveTo(x, y, x - size, y);
    ctx.quadraticCurveTo(x, y, x, y - size);
    ctx.fill();
  }

  loop() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    if (this.enabled) {
      for (const m of this.motes) {
        m.x += m.vx;
        m.y += m.vy;
        m.phase += 0.018;
        if (m.y < -12) { m.y = this.h + 12; m.x = Math.random() * this.w; }
        if (m.x < -12) m.x = this.w + 12;
        if (m.x > this.w + 12) m.x = -12;
        const a = m.alpha * (0.65 + 0.35 * Math.sin(m.phase));
        ctx.fillStyle = `rgba(210, 232, 255, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const ring = this.rings[i];
        ring.r += (ring.maxR - ring.r) * 0.08 + 5;
        ring.alpha *= 0.93;
        if (ring.alpha < 0.02) { this.rings.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = ring.alpha;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.width;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const p = this.sparks[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.12;
        p.vx *= 0.99;
        p.rot += p.vRot;
        p.alpha -= p.decay;
        if (p.alpha <= 0) { this.sparks.splice(i, 1); continue; }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.kind === 'star') this.drawStar4(0, 0, p.size * 1.15);
        else if (p.kind === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -p.size); ctx.lineTo(p.size * 0.65, 0); ctx.lineTo(0, p.size); ctx.lineTo(-p.size * 0.65, 0);
          ctx.closePath(); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    requestAnimationFrame(() => this.loop());
  }
}

/**
 * Controlador de movimiento 3D sincronizado entre Three.js (placa 3D), imagen PNG personalizada y tipografía
 */
export class PlaqueMotionEngine {
  constructor(plaqueEl, threePlaque) {
    this.el = plaqueEl;
    this.threePlaque = threePlaque;
    this.speed = 1.0;
    this.t = 0;
    this.pointerActive = false;
    this.pointerRx = 0;
    this.pointerRy = 0;
    this.currentRx = 0;
    this.currentRy = 0;
    this.bindPointer();
    this.tick();
  }

  setSpeed(speed) {
    this.speed = Math.max(0.5, Math.min(1.8, Number(speed) || 1.0));
    if (this.threePlaque) this.threePlaque.speed = this.speed;
  }

  bindPointer() {
    const stage = this.el.parentElement;
    if (!stage) return;

    const handleMove = (clientX, clientY) => {
      const rect = stage.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((clientY - rect.top) / rect.height - 0.5) * 2;
      this.pointerActive = true;
      this.pointerRy = Math.max(-1, Math.min(1, nx)) * 20;
      this.pointerRx = Math.max(-1, Math.min(1, -ny)) * 12;
    };

    stage.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' || e.buttons > 0) handleMove(e.clientX, e.clientY);
    });
    stage.addEventListener('pointerleave', () => { this.pointerActive = false; });
    stage.addEventListener('pointerup', () => { this.pointerActive = false; });
  }

  tick() {
    this.t += 0.02 * this.speed;

    const autoRy = Math.sin(this.t) * 14.5;
    const autoRx = Math.cos(this.t * 0.72) * 4.5;
    const floatY = Math.sin(this.t * 1.15) * 7;

    const targetRy = this.pointerActive ? this.pointerRy : autoRy;
    const targetRx = this.pointerActive ? this.pointerRx : autoRx;

    this.currentRy += (targetRy - this.currentRy) * 0.08;
    this.currentRx += (targetRx - this.currentRx) * 0.08;

    const normX = (this.currentRy / 18) * 50 + 50;
    const normY = (-this.currentRx / 14) * 50 + 50;
    const glintTL = Math.max(0, Math.min(1, (-this.currentRy + 6) / 16));
    const glintBR = Math.max(0, Math.min(1, (this.currentRy + 6) / 16));

    this.el.style.setProperty('--rx', `${this.currentRx.toFixed(2)}deg`);
    this.el.style.setProperty('--ry', `${this.currentRy.toFixed(2)}deg`);
    this.el.style.setProperty('--float-y', `${floatY.toFixed(2)}px`);
    this.el.style.setProperty('--sheen-x', `${normX.toFixed(1)}%`);
    this.el.style.setProperty('--sheen-y', `${normY.toFixed(1)}%`);
    this.el.style.setProperty('--holo-pos', `${(normX * 1.6).toFixed(1)}% ${(normY * 1.6).toFixed(1)}%`);
    this.el.style.setProperty('--glint-tl', glintTL.toFixed(3));
    this.el.style.setProperty('--glint-br', glintBR.toFixed(3));

    if (this.threePlaque) {
      this.threePlaque.setTilt(this.currentRx, this.currentRy, floatY);
      this.threePlaque.render();
    }

    requestAnimationFrame(() => this.tick());
  }
}

export function renderPlaqueData({ plaqueEl, threePlaque, person, mode = 'mvp', config, customPlaques = {} }) {
  const level = Math.max(1, Math.min(50, Number(person.level) || 1));
  const tier = getTierForLevel(level);
  const isLevel50 = level >= 50;
  const accent = config.accentOverride || tier.primary;
  const levelColor = config.levelColorOverride || (tier.isMythic ? '#ffffff' : accent);

  plaqueEl.style.setProperty('--tier-primary', accent);
  plaqueEl.style.setProperty('--tier-secondary', tier.secondary);
  plaqueEl.style.setProperty('--tier-glow', tier.glow);
  plaqueEl.style.setProperty('--holo-strength', config.showHoloFoil ? String(tier.holoStrength) : '0');
  plaqueEl.style.setProperty('--glint-strength', config.showStarGlints ? String(tier.glintStrength) : '0');
  plaqueEl.style.setProperty('--name-font', `"${config.fontFamily || 'Cinzel'}", serif`);
  plaqueEl.style.setProperty('--name-color', config.nameColor || '#ffffff');
  plaqueEl.style.setProperty('--level-color', levelColor);
  plaqueEl.style.setProperty('--avatar-top', `${config.avatarTopPct ?? 33}%`);
  plaqueEl.style.setProperty('--name-top', `${config.nameTopPct ?? 60}%`);
  plaqueEl.style.setProperty('--level-top', `${config.levelTopPct ?? 78}%`);
  plaqueEl.style.setProperty('--plaque-scale', String(config.plaqueScale ?? 1.0));

  plaqueEl.dataset.tier = String(tier.id);
  plaqueEl.dataset.mode = mode;
  plaqueEl.classList.toggle('is-mythic', Boolean(tier.isMythic));
  plaqueEl.classList.toggle('is-level-50', isLevel50);

  // ¿Hay placa PNG personalizada subida para este tier?
  const customUrl = resolveCustomPlaqueUrl(tier.id, customPlaques);
  const customImg = plaqueEl.querySelector('#custom-plaque-img');
  const customHolo = plaqueEl.querySelector('#custom-plaque-holo');

  if (customUrl) {
    plaqueEl.classList.add('has-custom-png');
    customImg.src = customUrl;
    customImg.hidden = false;
    customHolo.hidden = !config.showHoloFoil;
    customHolo.style.webkitMaskImage = `url("${customUrl}")`;
    customHolo.style.maskImage = `url("${customUrl}")`;
    if (threePlaque) threePlaque.setVisible(false);
  } else {
    plaqueEl.classList.remove('has-custom-png');
    customImg.hidden = true;
    customHolo.hidden = true;
    if (threePlaque) {
      threePlaque.setVisible(true);
      threePlaque.buildForTier(tier, config.accentOverride, level);
    }
  }

  // Encabezado flotante sobre la placa
  const modeBanner = document.getElementById('stage-mode-banner');
  const tierBadge = document.getElementById('stage-tier-badge');
  if (mode === 'levelup') {
    modeBanner.textContent = isLevel50 ? '✦ NIVEL MÁXIMO ALCANZADO ✦' : '★ ¡SUBIÓ DE NIVEL! ★';
    modeBanner.classList.add('is-levelup');
  } else {
    modeBanner.textContent = isLevel50 ? '✦ LEYENDA MVP · NIVEL 50 ✦' : '◆ MVP DEL CLUB DE FANS ◆';
    modeBanner.classList.remove('is-levelup');
  }
  tierBadge.textContent = `${tier.name} · ${config.clubTitle || 'CLUB DE FANS'}`;
  tierBadge.hidden = !config.showTierLabel;

  // Avatar
  const avatarWrap = plaqueEl.querySelector('#plaque-avatar-wrap');
  const avatarImg = plaqueEl.querySelector('#plaque-avatar-img');
  const avatarFallback = plaqueEl.querySelector('#plaque-avatar-fallback');
  avatarWrap.hidden = !config.showAvatar;
  const initial = (person.nickname || person.username || 'M').trim().charAt(0).toUpperCase();
  avatarFallback.textContent = initial;
  if (person.avatarUrl) {
    avatarImg.src = person.avatarUrl;
    avatarImg.hidden = false;
    avatarFallback.hidden = true;
    avatarImg.onerror = () => {
      avatarImg.hidden = true;
      avatarFallback.hidden = false;
    };
  } else {
    avatarImg.hidden = true;
    avatarFallback.hidden = false;
  }

  // Nombre y @usuario
  const nameEl = plaqueEl.querySelector('#plaque-name');
  const handleEl = plaqueEl.querySelector('#plaque-handle');
  nameEl.textContent = person.nickname || person.username || 'Fan MVP';
  handleEl.textContent = person.username ? `@${person.username}` : '';
  handleEl.hidden = !config.showHandle || !person.username;

  // Nivel y evolución
  const levelNumEl = plaqueEl.querySelector('#plaque-level-num');
  const prevEl = document.getElementById('stage-prev-level');
  levelNumEl.textContent = String(level);

  if (mode === 'levelup' && config.showPrevLevel) {
    prevEl.hidden = false;
    prevEl.textContent =
      person.previousLevel > 0
        ? `NV. ${person.previousLevel}  ➔  NV. ${level}`
        : `¡NUEVO MIEMBRO NIVEL ${level}!`;
  } else {
    prevEl.hidden = true;
  }

  return tier;
}
