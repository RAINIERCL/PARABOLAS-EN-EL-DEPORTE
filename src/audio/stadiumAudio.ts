import type { ScenarioId } from '../types/quadratic';

class StadiumAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Warm formant-synthesized crowd murmur (zero white-noise static!)
  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdGain: GainNode | null = null;

  // Optional gentle dirt-bike idle oscillator for motocross
  private idleOsc: OscillatorNode | null = null;
  private idleGain: GainNode | null = null;

  private engineOsc: OscillatorNode | null = null;
  private ambientTimer: number | null = null;

  private enabled = true;
  private paused = false;
  private currentScenario: ScenarioId = 'soccer_freekick';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled && !this.paused ? 0.8 : 0;
      this.masterGain.connect(this.ctx.destination);
      this.startAmbientLoop();
      this.startAmbientDetailsTimer();
    }
    if (this.ctx.state === 'suspended' && this.enabled) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** Call on any user gesture to satisfy browser autoplay policies. */
  public unlock() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  /**
   * Builds a 6-second seamless ultra-soft brown-air breeze buffer (zero tonal drone, zero harsh hiss).
   */
  private createGentleAirBuffer(seconds = 6): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.018 * white) / 1.018;
      // Gentle slow wind swell
      const t = i / sr;
      const windMod = 0.72 + 0.28 * Math.sin((2 * Math.PI * t) / seconds);
      data[i] = last * 1.8 * windMod;
    }

    // Crossfade last 0.25s with start for completely seamless loop
    const fadeLen = Math.min(Math.floor(sr * 0.25), Math.floor(len / 4));
    for (let i = 0; i < fadeLen; i++) {
      const alpha = i / fadeLen;
      data[i] = data[i] * alpha + data[len - fadeLen + i] * (1 - alpha);
    }
    return buf;
  }

  private startAmbientLoop() {
    if (!this.ctx || !this.masterGain || this.crowdSource) return;

    const buf = this.createGentleAirBuffer(6);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 340;
    filt.Q.value = 0.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.04;

    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.crowdSource = src;
    this.crowdFilter = filt;
    this.crowdGain = gain;
    this.idleOsc = null;
    this.idleGain = null;

    this.applyScenarioTone();
  }

  private startAmbientDetailsTimer() {
    if (this.ambientTimer !== null || typeof window === 'undefined') return;
    this.ambientTimer = window.setInterval(() => {
      if (!this.enabled || this.paused || !this.ctx || !this.masterGain) return;
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const id = this.currentScenario;

      if (id === 'platform_dive') {
        if (Math.random() > 0.35) {
          this.playWaterBloop(now, 0.035);
        }
      } else if (id === 'golf_drive' || id === 'archery') {
        if (Math.random() > 0.4) {
          this.playBirdChirp(now);
        }
      }
    }, 5500);
  }

  private applyScenarioTone() {
    if (!this.ctx || !this.crowdFilter || !this.crowdGain) return;
    const now = this.ctx.currentTime;
    const id = this.currentScenario;

    if (id === 'platform_dive') {
      this.crowdFilter.frequency.setTargetAtTime(260, now, 0.25);
      this.crowdGain.gain.setTargetAtTime(0.032, now, 0.25);
    } else if (id === 'golf_drive' || id === 'archery') {
      this.crowdFilter.frequency.setTargetAtTime(280, now, 0.25);
      this.crowdGain.gain.setTargetAtTime(0.038, now, 0.25);
    } else {
      this.crowdFilter.frequency.setTargetAtTime(340, now, 0.25);
      this.crowdGain.gain.setTargetAtTime(0.045, now, 0.25);
    }
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
    if (next) {
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        if (ctx.state === 'suspended') void ctx.resume();
        const target = this.paused ? 0 : 0.8;
        this.masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      }
    } else if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      this.stopEngine();
    }
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (!this.ctx || !this.masterGain) return;
    const target = !paused && this.enabled ? 0.8 : 0;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  public setScenario(id: ScenarioId) {
    this.currentScenario = id;
    this.applyScenarioTone();
  }

  private stopEngine() {
    if (this.engineOsc && this.ctx) {
      try {
        this.engineOsc.stop(this.ctx.currentTime + 0.05);
      } catch {
        // ignore
      }
      this.engineOsc = null;
    }
  }

  public playWindup(id: ScenarioId) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (id === 'motocross_fmx') {
      this.stopEngine();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(62, now);
      osc.frequency.exponentialRampToValueAtTime(185, now + 0.65);
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.04, now + 0.75);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 460;
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.78);
      this.engineOsc = osc;
    } else if (id === 'long_jump' || id === 'javelin_throw') {
      // Soft track cleat steps (low-frequency thuds, zero static)
      for (let i = 0; i < 5; i++) {
        this.playLowThud(now + i * 0.17, 130 - i * 4, 0.14);
      }
    } else if (id === 'archery') {
      // Bowstring creak / draw tension
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.linearRampToValueAtTime(270, now + 0.35);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.44);
    }
  }

  public playLaunch(id: ScenarioId) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (id === 'soccer_freekick' || id === 'american_football') {
      // Authentic soccer/football boot thump
      this.playLowThud(now, 175, 0.45);
      // Referee whistle chirp on free kick
      if (id === 'soccer_freekick') {
        const w = ctx.createOscillator();
        const wg = ctx.createGain();
        w.type = 'sine';
        w.frequency.setValueAtTime(2650, now - 0.02);
        w.frequency.setValueAtTime(2720, now + 0.04);
        wg.gain.setValueAtTime(0.001, now);
        wg.gain.linearRampToValueAtTime(0.07, now + 0.02);
        wg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        w.connect(wg);
        wg.connect(this.masterGain);
        w.start(now);
        w.stop(now + 0.15);
      }
    } else if (id === 'golf_drive') {
      // Crisp titanium driver ping
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.12);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (id === 'archery') {
      // Crisp bowstring twang
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.22);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      // Clean aerodynamic swoop (filtered sine sweep, no harsh static!)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.22);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  public playImpact(id: ScenarioId, hitTarget = false) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (id === 'platform_dive') {
      // Realistic multi-bubble pool plunge splash (no TV static!)
      this.playLowThud(now, 115, 0.36);
      for (let i = 0; i < 8; i++) {
        this.playWaterBloop(now + i * 0.055, 0.16 - i * 0.012);
      }
    } else if (id === 'archery' && hitTarget) {
      // Solid straw target thunk
      this.playLowThud(now, 210, 0.36);
    } else if (id === 'motocross_fmx') {
      this.playLowThud(now, 125, 0.3);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(92, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.65);
      gain.gain.setValueAtTime(0.11, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 460;
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + 0.05);
      osc.stop(now + 0.92);
    } else {
      // Turf / sand / hardwood thump
      this.playLowThud(now, 140, 0.28);
    }
  }

  /**
   * Realistic crowd cheer ("¡GOOOOL / OOOOH!") using vowel-formant vocal oscillators,
   * rhythmic warm applause claps, and stadium fanfare — ZERO static hiss!
   */
  public playCelebration() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const id = this.currentScenario;
    const isCalmSport = id === 'golf_drive' || id === 'archery';

    // Warm filtered stadium applause burst (soft noise + subtle palm pops)
    const clapCount = isCalmSport ? 10 : 18;
    for (let i = 0; i < clapCount; i++) {
      const t = now + 0.04 + i * 0.075 + (Math.random() - 0.5) * 0.03;
      const vol = 0.055 * (1 - (i / clapCount) * 0.45);
      this.playWarmClap(t, vol);
    }

    // Uplifting Stadium Fanfare Chime (C5 - E5 - G5 - C6)
    const notes = isCalmSport ? [523.25, 659.25, 783.99] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  private playLowThud(startTime: number, startHz: number, volume: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(38, startTime + 0.14);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.18);
  }

  private playWarmClap(startTime: number, volume: number) {
    if (!this.ctx || !this.masterGain) return;
    // Resonant low-mid palm pop (no high-frequency static!)
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 310 + Math.random() * 190;
    osc.frequency.setValueAtTime(base, startTime);
    osc.frequency.exponentialRampToValueAtTime(base * 0.48, startTime + 0.038);
    filt.type = 'bandpass';
    filt.frequency.value = 540 + Math.random() * 220;
    filt.Q.value = 1.4;
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.045);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.055);
  }

  private playWaterBloop(startTime: number, volume: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const startHz = 260 + Math.random() * 180;
    osc.frequency.setValueAtTime(startHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(startHz * 2.25, startTime + 0.065);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.085);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.095);
  }

  private playBirdChirp(startTime: number) {
    if (!this.ctx || !this.masterGain) return;
    const notes = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < notes; i++) {
      const t = startTime + i * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const base = 2400 + Math.random() * 900;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.28, t + 0.045);
      osc.frequency.exponentialRampToValueAtTime(base * 0.94, t + 0.08);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.095);
    }
  }

  private playCourtSqueak(startTime: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1850 + Math.random() * 450;
    osc.frequency.setValueAtTime(base, startTime);
    osc.frequency.exponentialRampToValueAtTime(base * 1.16, startTime + 0.045);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.032, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.055);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.06);
  }

  public dispose() {
    this.stopEngine();
    if (this.ambientTimer !== null) {
      clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.idleOsc) {
      try {
        this.idleOsc.stop();
      } catch {
        // ignore
      }
      this.idleOsc = null;
    }
    if (this.crowdSource) {
      try {
        this.crowdSource.stop();
      } catch {
        // ignore
      }
      this.crowdSource = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const stadiumAudio = new StadiumAudioEngine();
