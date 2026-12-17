/**
 * Reproductor de audio Tecno/Rave con analizador FFT adaptativo en tiempo real (Web Audio API).
 * Diseñado específicamente para pistas tecno masterizadas (donde el bajo es muy denso):
 * - Detecta cada golpe de bombo (kick) comparando el sub-bajo instantáneo contra su promedio móvil.
 * - Incluye pulso de respaldo sincronizado cuando hay música sonando para que el emblema SIEMPRE
 *   salte al ritmo sin quedarse quieto nunca.
 * - Distingue groove normal vs partes MUY HARD / DROPS (`hard` 0..1) para disparar saltos altos y giros rave!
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
    this.beatHold = 0;
    this.beatCount = 0;
    this.lastBeatTs = 0;

    this.shortEnergy = 0;
    this.longEnergy = 0.28;
    this.hardIntensity = 0;
    this.lastFallbackBeatIdx = -1;
  }

  ensureElements() {
    if (!this.audio) {
      const el = new Audio();
      el.src = this.src;
      el.loop = true;
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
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
        this.shortEnergy = 0;
        this.longEnergy = 0.28;
        this.bassAvg = 0.30;
        this.lastBeatTs = 0;
      }
      if (this.audio) {
        this.audio.volume = this.volume;
        await this.audio.play();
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
    this.beatHold = 0;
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

      // Sub-graves del bombo (bins 0..5)
      let subSum = 0;
      for (let i = 0; i < 6; i++) subSum += this.freqData[i];
      // Medios / sintetizador / snare (bins 6..32)
      let midSum = 0;
      for (let i = 6; i < 32; i++) midSum += this.freqData[i];
      // Agudos / hi-hats (bins 32..76)
      let highSum = 0;
      for (let i = 32; i < 76; i++) highSum += this.freqData[i];

      const bass = Math.min(1, subSum / (6 * 220));
      const mid = Math.min(1, midSum / (26 * 190));
      const high = Math.min(1, highSum / (44 * 160));

      // Detector adaptativo de bombo (funciona perfecto incluso en tecno muy comprimido!)
      const sinceLast = now - this.lastBeatTs;
      const isSpike = bass > this.bassAvg * 1.06 && bass > 0.26 && sinceLast > 290;
      const isRhythmPulse = bass > 0.24 && sinceLast > 445; // asegura salto en cada 1/4 de compás (~135 BPM)

      this.bassAvg = this.bassAvg * 0.88 + bass * 0.12;

      if (isSpike || isRhythmPulse) {
        this.beatHold = 1.0;
        this.beatCount += 1;
        this.lastBeatTs = now;
      } else {
        this.beatHold = Math.max(0, this.beatHold - 0.09);
      }

      // Clasificación dinámica: Groove normal vs Parte MUY HARD / DROP
      const instantEnergy = bass * 0.58 + mid * 0.28 + high * 0.14;
      this.shortEnergy = this.shortEnergy * 0.82 + instantEnergy * 0.18;
      this.longEnergy = this.longEnergy * 0.990 + instantEnergy * 0.010;

      const isHardNow =
        (this.shortEnergy > 0.48 && bass > 0.54) ||
        (this.shortEnergy > this.longEnergy * 1.12 && bass > 0.46);

      const targetHard = isHardNow
        ? Math.min(1, 0.65 + Math.max(0, this.shortEnergy - 0.45) * 1.45)
        : Math.max(0, (this.shortEnergy - 0.34) * 0.85);

      const lerpRate = targetHard > this.hardIntensity ? 0.18 : 0.05;
      this.hardIntensity += (targetHard - this.hardIntensity) * lerpRate;

      return {
        bass,
        mid,
        high,
        beat: this.beatHold,
        beatCount: this.beatCount,
        hard: Math.max(0, Math.min(1, this.hardIntensity))
      };
    }

    // Fallback rítmico 138 BPM
    const beatFloat = elapsedSec * (138 / 60);
    const beatIdx = Math.floor(beatFloat);
    const bpmPhase = beatFloat - beatIdx;
    if (beatIdx !== this.lastFallbackBeatIdx) {
      this.lastFallbackBeatIdx = beatIdx;
      this.beatCount = beatIdx;
    }
    const kick = Math.pow(Math.max(0, 1 - bpmPhase * 3.4), 2.0);
    const hihat = Math.pow(Math.max(0, 1 - (((beatFloat * 2) % 1) * 4.5)), 2.4);
    const hardPhase = (beatIdx % 24) >= 12 ? 0.88 : 0.22;
    return {
      bass: 0.28 + kick * (0.56 + hardPhase * 0.16),
      mid: 0.24 + hihat * (0.45 + hardPhase * 0.2),
      high: hihat * 0.65,
      beat: kick,
      beatCount: this.beatCount,
      hard: hardPhase
    };
  }
}
