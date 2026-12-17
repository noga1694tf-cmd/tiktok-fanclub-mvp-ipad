/**
 * Reproductor de audio Tecno/Rave con analizador FFT en tiempo real (Web Audio API).
 * Extrae graves (bass), medios (mid) y golpe de bombo (beat) a 60 FPS para sincronizar
 * los láseres DMX, luces estroboscópicas y rebote 3D de la placa con la canción real.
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
          this.analyser.smoothingTimeConstant = 0.72;
          source.connect(this.analyser);
          this.analyser.connect(this.ctx.destination);
          this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        } catch {
          // Si el navegador limita MediaElementSource, sigue reproduciendo con fallback de BPM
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
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch { /* noop */ }
    }
  }

  /**
   * Devuelve energía reactiva { bass, mid, high, beat } entre 0 y 1.
   * Si el audio real aún no arrancó (ej. bloqueo autoplay), genera un pulso club de 136 BPM.
   */
  sample(elapsedSec = 0) {
    if (this.analyser && this.freqData && this.audio && !this.audio.paused) {
      this.analyser.getByteFrequencyData(this.freqData);
      let bassSum = 0;
      for (let i = 0; i < 8; i++) bassSum += this.freqData[i];
      let midSum = 0;
      for (let i = 8; i < 32; i++) midSum += this.freqData[i];
      let highSum = 0;
      for (let i = 32; i < 72; i++) highSum += this.freqData[i];

      const bass = Math.min(1, bassSum / (8 * 230));
      const mid = Math.min(1, midSum / (24 * 200));
      const high = Math.min(1, highSum / (40 * 170));

      const delta = bass - this.prevBass;
      this.prevBass = bass * 0.65 + this.prevBass * 0.35;
      if (delta > 0.14 && bass > 0.42) {
        this.beatHold = 1.0;
      } else {
        this.beatHold = Math.max(0, this.beatHold - 0.10);
      }
      return { bass, mid, high, beat: this.beatHold };
    }

    // Fallback rítmico 136 BPM si está silenciado o pendiente de desbloqueo de audio
    const bpmPhase = (elapsedSec * (136 / 60)) % 1;
    const kick = Math.pow(Math.max(0, 1 - bpmPhase * 3.8), 2.2);
    const hihat = Math.pow(Math.max(0, 1 - (((elapsedSec * (272 / 60)) % 1) * 5.0)), 2.5);
    return {
      bass: 0.25 + kick * 0.72,
      mid: 0.22 + hihat * 0.55,
      high: hihat * 0.65,
      beat: kick
    };
  }
}
