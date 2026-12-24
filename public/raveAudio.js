import { assetUrl, ownUrl } from './assets.js';

/**
 * Reproductor de audio Tecno/Rave con analizador FFT de Contraste Dinámico (Web Audio API).
 * Calibra la energía contra el PICO REAL móvil de la propia canción (`rollingPeak`),
 * separando claramente 3 zonas para que los drops se sientan con fuerza brutal sin saturar:
 * - Zona 1 (Suave / Subida): `hard = 0`, `crazy = 0` -> movimiento sutil y limpio.
 * - Zona 2 (Groove medio): `hard = 0.2..0.5`, `crazy = 0` -> bote rítmico ordenado.
 * - Zona 3 (Drop MUY HARD >= 88% del pico): `hard -> 1.0`, `crazy -> 1.0` -> explosión de fuerza!
 */
export class TechnoRavePlayer {
  constructor(src = '/audio/tecno-rave.mp3') {
    this.src = src;
    this.audio = null;
    this.ctx = null;
    this.analyser = null;
    this.freqData = null;
    this.isPlaying = false;
    this.volume = 0.75;

    this.bassAvg = 0.30;
    this.midHighAvg = 0.22;
    this.beatHold = 0;
    this.snareHold = 0;
    this.beatCount = 0;
    this.lastBeatTs = 0;
    this.lastSnareTs = 0;

    this.shortEnergy = 0;
    this.rollingPeak = 0.55;
    this.hardIntensity = 0;
    this.crazyIntensity = 0;
    this.lastFallbackBeatIdx = -1;
  }

  ensureElements() {
    if (!this.audio) {
      const el = new Audio();
      el.crossOrigin = 'anonymous'; // antes de src: la canción puede venir de la copia externa
      el.src = assetUrl(this.src);
      el.loop = true;
      el.preload = 'auto';
      el.volume = this.volume;
      this.audio = el;
    }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
          const source = this.ctx.createMediaElementSource(this.audio);
          this.analyser = this.ctx.createAnalyser();
          this.analyser.fftSize = 256;
          this.analyser.smoothingTimeConstant = 0.58;
          source.connect(this.analyser);
          this.analyser.connect(this.ctx.destination);
          this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        } catch {
          this.analyser = null;
        }
      }
    }
  }

  setVolume(v) {
    const clamped = Math.max(0, Math.min(1, Number(v)));
    if (Number.isFinite(clamped)) {
      this.volume = clamped;
      if (this.audio) this.audio.volume = clamped;
    }
  }

  async play(restart = false) {
    this.ensureElements();
    try {
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (restart && this.audio) {
        this.audio.currentTime = 0;
        this.beatCount = 0;
        this.hardIntensity = 0;
        this.crazyIntensity = 0;
        this.shortEnergy = 0;
        this.rollingPeak = 0.55;
        this.bassAvg = 0.30;
        this.midHighAvg = 0.22;
        this.lastBeatTs = 0;
      }
      if (this.audio) {
        this.audio.volume = this.volume;
        await this.audio.play().catch((err) => {
          // Si la copia externa falla, la canción sale de este servidor
          if (err?.name === 'NotAllowedError' || this.audio.src.startsWith(location.origin)) throw err;
          this.audio.src = ownUrl(this.src);
          return this.audio.play();
        });
        this.isPlaying = true;
        return true;
      }
    } catch {
      this.isPlaying = false;
    }
    return false;
  }

  stop() {
    this.isPlaying = false;
    this.hardIntensity = 0;
    this.crazyIntensity = 0;
    this.beatHold = 0;
    this.snareHold = 0;
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch { /* noop */ }
    }
  }

  sample(elapsedSec = 0) {
    const now = performance.now();

    if (this.analyser && this.freqData && this.audio && !this.audio.paused) {
      this.analyser.getByteFrequencyData(this.freqData);

      let subSum = 0;
      for (let i = 0; i < 6; i++) subSum += this.freqData[i];
      let midSum = 0;
      for (let i = 6; i < 32; i++) midSum += this.freqData[i];
      let highSum = 0;
      for (let i = 32; i < 80; i++) highSum += this.freqData[i];

      const bass = Math.min(1, subSum / (6 * 220));
      const mid = Math.min(1, midSum / (26 * 192));
      const high = Math.min(1, highSum / (48 * 158));
      const midHigh = mid * 0.62 + high * 0.38;

      // 1. Detector de bombo (kick) limpio y rítmico
      const sinceLast = now - this.lastBeatTs;
      const isSpike = bass > this.bassAvg * 1.07 && bass > 0.28 && sinceLast > 310;
      const isRhythmPulse = bass > 0.26 && sinceLast > 455;
      this.bassAvg = this.bassAvg * 0.88 + bass * 0.12;

      if (isSpike || isRhythmPulse) {
        this.beatHold = 1.0;
        this.beatCount += 1;
        this.lastBeatTs = now;
      } else {
        this.beatHold = Math.max(0, this.beatHold - 0.10);
      }

      // 2. Golpes de caja / synth marcados (solo picos reales)
      const sinceSnare = now - this.lastSnareTs;
      if (midHigh > this.midHighAvg * 1.18 && midHigh > 0.34 && sinceSnare > 200) {
        this.snareHold = 1.0;
        this.lastSnareTs = now;
      } else {
        this.snareHold = Math.max(0, this.snareHold - 0.15);
      }
      this.midHighAvg = this.midHighAvg * 0.88 + midHigh * 0.12;

      // 3. Contraste dinámico calibrado contra el PICO REAL de la pista!
      const instantEnergy = bass * 0.54 + mid * 0.28 + high * 0.18;
      this.shortEnergy = this.shortEnergy * 0.84 + instantEnergy * 0.16;
      // El pico móvil sube al instante con los drops fuertes y decae muy despacio para mantener referencia real
      if (this.shortEnergy > this.rollingPeak) {
        this.rollingPeak = this.shortEnergy;
      } else {
        this.rollingPeak = Math.max(0.48, this.rollingPeak * 0.9985);
      }

      const ratio = this.shortEnergy / Math.max(0.45, this.rollingPeak);

      // Zona 1 (<0.74): sutil | Zona 2 (0.74..0.88): groove medio | Zona 3 (>=0.88 + bajo fuerte): DROP HARD!
      let targetHard = 0;
      if (ratio >= 0.88 && bass > 0.54) {
        targetHard = Math.min(1, 0.72 + (ratio - 0.88) * 2.4);
      } else if (ratio >= 0.74 && bass > 0.42) {
        targetHard = ((ratio - 0.74) / 0.14) * 0.48;
      }
      this.hardIntensity += (targetHard - this.hardIntensity) * (targetHard > this.hardIntensity ? 0.16 : 0.065);

      // Crazy SOLO se enciende en los momentos verdaderamente explosivos (ratio >= 0.91 y synth/bajo al máximo)
      const targetCrazy = (ratio >= 0.91 && bass > 0.58 && midHigh > 0.42)
        ? Math.min(1, 0.65 + (ratio - 0.91) * 3.8)
        : 0;
      this.crazyIntensity += (targetCrazy - this.crazyIntensity) * (targetCrazy > this.crazyIntensity ? 0.18 : 0.075);

      return {
        bass,
        mid,
        high,
        beat: this.beatHold,
        snare: this.snareHold,
        beatCount: this.beatCount,
        hard: Math.max(0, Math.min(1, this.hardIntensity)),
        crazy: Math.max(0, Math.min(1, this.crazyIntensity))
      };
    }

    // Fallback 138 BPM con contraste claro: 16 tiempos suaves -> 8 medios -> 8 HARD DROP
    const beatFloat = elapsedSec * (138 / 60);
    const beatIdx = Math.floor(beatFloat);
    const bpmPhase = beatFloat - beatIdx;
    if (beatIdx !== this.lastFallbackBeatIdx) {
      this.lastFallbackBeatIdx = beatIdx;
      this.beatCount = beatIdx;
    }
    const kick = Math.pow(Math.max(0, 1 - bpmPhase * 3.4), 2.0);
    const snare = Math.pow(Math.max(0, 1 - (((beatFloat * 2 + 0.5) % 1) * 4.5)), 2.2);
    const cycle = beatIdx % 32;
    const hardPhase = cycle >= 24 ? 0.95 : (cycle >= 16 ? 0.40 : 0.08);
    const crazyPhase = cycle >= 24 ? 0.85 : 0.0;
    return {
      bass: 0.24 + kick * (0.45 + hardPhase * 0.30),
      mid: 0.20 + snare * (0.35 + crazyPhase * 0.35),
      high: snare * (0.30 + crazyPhase * 0.45),
      beat: kick,
      snare,
      beatCount: this.beatCount,
      hard: hardPhase,
      crazy: crazyPhase
    };
  }
}
