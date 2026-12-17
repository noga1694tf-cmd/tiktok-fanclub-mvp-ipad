/**
 * Reproductor de audio Tecno/Rave con analizador FFT en tiempo real (Web Audio API).
 * Detecta en vivo:
 * - bass, mid, high (0..1)
 * - beat (golpe instantáneo del bombo) + beatCount (contador de tiempos 1-2-3-4 para baile sincronizado)
 * - hardIntensity (0..1): distingue entre groove rave normal y los DROPS / partes muy HARD
 *   donde el emblema 3D se pone a saltar y bailar agresivamente al ritmo tecno!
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

    this.prevBass = 0;
    this.beatHold = 0;
    this.beatCount = 0;
    this.lastBeatTs = 0;

    // Medición de intensidad para detectar drops / partes muy HARD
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
          this.analyser.smoothingTimeConstant = 0.68;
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

  /**
   * Devuelve energía reactiva { bass, mid, high, beat, beatCount, hard } a 60 FPS.
   */
  sample(elapsedSec = 0) {
    const now = performance.now();

    if (this.analyser && this.freqData && this.audio && !this.audio.paused) {
      this.analyser.getByteFrequencyData(this.freqData);

      // Sub-graves y bombo (bins 0..7)
      let bassSum = 0;
      for (let i = 0; i < 8; i++) bassSum += this.freqData[i];
      // Medios / sintetizador / snare (bins 8..34)
      let midSum = 0;
      for (let i = 8; i < 34; i++) midSum += this.freqData[i];
      // Agudos / hi-hats / rave synth lead (bins 34..76)
      let highSum = 0;
      for (let i = 34; i < 76; i++) highSum += this.freqData[i];

      const bass = Math.min(1, bassSum / (8 * 225));
      const mid = Math.min(1, midSum / (26 * 195));
      const high = Math.min(1, highSum / (42 * 165));

      // Detección precisa de golpe de bombo (kick) con enfriamiento mínimo 220ms (~270 BPM max)
      const bassDelta = bass - this.prevBass;
      this.prevBass = bass * 0.62 + this.prevBass * 0.38;
      if (bassDelta > 0.11 && bass > 0.44 && now - this.lastBeatTs > 220) {
        this.beatHold = 1.0;
        this.beatCount += 1;
        this.lastBeatTs = now;
      } else {
        this.beatHold = Math.max(0, this.beatHold - 0.085);
      }

      // Energía combinada para distinguir groove normal vs DROP / parte muy HARD
      const instantEnergy = bass * 0.56 + mid * 0.30 + high * 0.14;
      this.shortEnergy = this.shortEnergy * 0.84 + instantEnergy * 0.16;
      this.longEnergy = this.longEnergy * 0.992 + instantEnergy * 0.008;

      const isHardNow =
        (this.shortEnergy > 0.52 && bass > 0.58) ||
        (this.shortEnergy > this.longEnergy * 1.16 && bass > 0.52);

      const targetHard = isHardNow
        ? Math.min(1, 0.55 + Math.max(0, this.shortEnergy - 0.48) * 1.4)
        : Math.max(0, (this.shortEnergy - 0.36) * 0.8);

      // Subida rápida al entrar el drop, bajada suave al calmarse
      const lerpRate = targetHard > this.hardIntensity ? 0.16 : 0.045;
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

    // Fallback rítmico 138 BPM con ciclos de 16 tiempos normal -> 16 tiempos HARD
    const beatFloat = elapsedSec * (138 / 60);
    const beatIdx = Math.floor(beatFloat);
    const bpmPhase = beatFloat - beatIdx;
    if (beatIdx !== this.lastFallbackBeatIdx) {
      this.lastFallbackBeatIdx = beatIdx;
      this.beatCount = beatIdx;
    }
    const kick = Math.pow(Math.max(0, 1 - bpmPhase * 3.6), 2.1);
    const hihat = Math.pow(Math.max(0, 1 - (((beatFloat * 2) % 1) * 4.5)), 2.4);
    const hardPhase = (beatIdx % 32) >= 16 ? 0.85 : 0.15;
    return {
      bass: 0.24 + kick * (0.58 + hardPhase * 0.18),
      mid: 0.22 + hihat * (0.45 + hardPhase * 0.2),
      high: hihat * 0.65,
      beat: kick,
      beatCount: this.beatCount,
      hard: hardPhase
    };
  }
}
