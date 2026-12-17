/**
 * Reproductor de audio Tecno/Rave con analizador FFT adaptativo (Web Audio API).
 * Detecta en vivo 3 niveles de energía:
 * - Normal Groove (bass + beat)
 * - Hard Drop (`hard` 0..1)
 * - Crazy / Acid / Snare Overdrive (`crazy` 0..1 + `snare` golpe agudo/medio)
 * Para disparar coreografías rave variadas y locas en las partes más intensas de la canción!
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
    this.longEnergy = 0.28;
    this.hardIntensity = 0;
    this.crazyIntensity = 0;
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
          this.analyser.smoothingTimeConstant = 0.54;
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
        this.longEnergy = 0.28;
        this.bassAvg = 0.30;
        this.midHighAvg = 0.22;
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

      const bass = Math.min(1, subSum / (6 * 215));
      const mid = Math.min(1, midSum / (26 * 185));
      const high = Math.min(1, highSum / (48 * 150));
      const midHigh = mid * 0.6 + high * 0.4;

      // 1. Detector adaptativo de bombo (kick)
      const sinceLast = now - this.lastBeatTs;
      const isSpike = bass > this.bassAvg * 1.05 && bass > 0.25 && sinceLast > 280;
      const isRhythmPulse = bass > 0.22 && sinceLast > 440;
      this.bassAvg = this.bassAvg * 0.87 + bass * 0.13;

      if (isSpike || isRhythmPulse) {
        this.beatHold = 1.0;
        this.beatCount += 1;
        this.lastBeatTs = now;
      } else {
        this.beatHold = Math.max(0, this.beatHold - 0.095);
      }

      // 2. Detector de caja / synth loco (snare / acid hit en medios y agudos)
      const sinceSnare = now - this.lastSnareTs;
      if (midHigh > this.midHighAvg * 1.12 && midHigh > 0.28 && sinceSnare > 140) {
        this.snareHold = 1.0;
        this.lastSnareTs = now;
      } else {
        this.snareHold = Math.max(0, this.snareHold - 0.14);
      }
      this.midHighAvg = this.midHighAvg * 0.86 + midHigh * 0.14;

      // 3. Energía dinámica: Normal vs Hard Drop vs Crazy Overdrive
      const instantEnergy = bass * 0.50 + mid * 0.30 + high * 0.20;
      this.shortEnergy = this.shortEnergy * 0.80 + instantEnergy * 0.20;
      this.longEnergy = this.longEnergy * 0.988 + instantEnergy * 0.012;

      const isHardNow =
        (this.shortEnergy > 0.45 && bass > 0.50) ||
        (this.shortEnergy > this.longEnergy * 1.10 && bass > 0.42);
      const targetHard = isHardNow
        ? Math.min(1, 0.65 + Math.max(0, this.shortEnergy - 0.42) * 1.5)
        : Math.max(0, (this.shortEnergy - 0.30) * 0.9);
      this.hardIntensity += (targetHard - this.hardIntensity) * (targetHard > this.hardIntensity ? 0.20 : 0.055);

      // Crazy sube cuando explotan synth + agudos + bajos juntos (las partes más locas de la pista!)
      const isCrazyNow =
        (midHigh > 0.44 && bass > 0.48) ||
        (this.shortEnergy > this.longEnergy * 1.18 && midHigh > 0.36) ||
        (this.shortEnergy > 0.58);
      const targetCrazy = isCrazyNow
        ? Math.min(1, 0.72 + Math.max(0, midHigh - 0.40) * 1.4)
        : Math.max(0, (this.hardIntensity - 0.55) * 0.9);
      this.crazyIntensity += (targetCrazy - this.crazyIntensity) * (targetCrazy > this.crazyIntensity ? 0.22 : 0.05);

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

    // Fallback rítmico 138 BPM con alternancia Normal -> Hard -> Crazy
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
    const hardPhase = cycle >= 8 ? 0.85 : 0.25;
    const crazyPhase = cycle >= 16 ? 0.95 : (cycle >= 8 ? 0.45 : 0.10);
    return {
      bass: 0.28 + kick * (0.56 + hardPhase * 0.16),
      mid: 0.24 + snare * (0.48 + crazyPhase * 0.22),
      high: snare * 0.70,
      beat: kick,
      snare,
      beatCount: this.beatCount,
      hard: hardPhase,
      crazy: crazyPhase
    };
  }
}
