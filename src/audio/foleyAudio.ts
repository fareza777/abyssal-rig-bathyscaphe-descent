/**
 * Pure Procedural Underwater Foley, Ocean Ambient & English Bridge Voice Callouts Engine
 * STRICT SALAF COMPLIANCE: ZERO musical instruments, ZERO melodies, ZERO BGM tracks, ZERO chords.
 * 100% synthesized hydrodynamic noise, mechanical clicks, pneumatic bursts, crystal shatter cascades,
 * metallic hull clangs, pressure creaks, pure non-musical piezoelectric sonar pulses, and English VO callouts.
 */

export type VoiceCalloutKey =
  | 'vo_launch'
  | 'vo_boss_alert'
  | 'vo_crush_warning'
  | 'vo_extract'
  | 'vo_capsule'
  | 'vo_act1'
  | 'vo_act2'
  | 'vo_act3'
  | 'vo_act4'
  | 'vo_act5';

class FoleyAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;
  private sfxEnabled = true;
  private ambientEnabled = true;

  // Continuous ambient nodes
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientMode: 'none' | 'surface' | 'underwater' = 'none';
  private lastDrillTime = 0;
  private lastBubbleTime = 0;
  private lastCreakTime = 0;
  private lastStratumEnvTime = 0;
  private lastVoiceTime: Record<string, number> = {};
  private activeVoiceEl: HTMLAudioElement | null = null;

  public configure(sfx: boolean, ambient: boolean): void {
    this.sfxEnabled = sfx;
    this.ambientEnabled = ambient;
    if (!this.ambientEnabled) {
      this.stopAmbient();
    } else if (this.ambientMode !== 'none' && !this.ambientSource) {
      this.setAmbientMode(this.ambientMode);
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.buildNoiseBuffers();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildNoiseBuffers(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const white = this.ctx.createBuffer(1, len, sr);
    const wd = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wd[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = white;

    const brown = this.ctx.createBuffer(1, len, sr);
    const bd = brown.getChannelData(0);
    let acc = 0;
    for (let i = 0; i < len; i++) {
      const r = Math.random() * 2 - 1;
      acc = (acc + 0.025 * r) / 1.025;
      bd[i] = Math.max(-1, Math.min(1, acc * 3.2));
    }
    this.brownBuf = brown;
  }

  /** Play studio-mastered English bridge voice-over callout (ZERO music!) */
  public playVoiceCallout(key: VoiceCalloutKey, minCooldownMs = 7000): void {
    if (!this.sfxEnabled) return;
    const now = Date.now();
    if (now - (this.lastVoiceTime[key] ?? 0) < minCooldownMs) return;
    this.lastVoiceTime[key] = now;
    try {
      if (this.activeVoiceEl) {
        this.activeVoiceEl.pause();
      }
      const el = new Audio(`./assets/audio/${key}.mp3`);
      el.volume = 0.85;
      this.activeVoiceEl = el;
      el.play().catch(() => {});
    } catch {
      // ignore autoplay block
    }
  }

  public setAmbientMode(mode: 'none' | 'surface' | 'underwater'): void {
    this.ambientMode = mode;
    if (!this.ambientEnabled || mode === 'none') {
      this.stopAmbient();
      return;
    }
    this.unlock();
    if (!this.ctx || !this.brownBuf) return;

    if (!this.ambientSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.brownBuf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mode === 'surface' ? 440 : 185;
      filter.Q.value = 0.85;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();

      this.ambientSource = src;
      this.ambientFilter = filter;
      this.ambientGain = gain;
    }

    const now = this.ctx.currentTime;
    if (this.ambientFilter && this.ambientGain) {
      const targetFreq = mode === 'surface' ? 460 : 175;
      const targetGain = mode === 'surface' ? 0.095 : 0.135;
      this.ambientFilter.frequency.setTargetAtTime(targetFreq, now, 0.35);
      this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.35);
    }
  }

  public updateUnderwaterTelemetry(speedRatio: number, depthNorm: number, pressureRatio: number, stratumIndex = 1): void {
    if (!this.ctx || !this.ambientEnabled || !this.ambientFilter || !this.ambientGain || this.ambientMode !== 'underwater') {
      return;
    }
    const now = this.ctx.currentTime;
    const freq = 120 + speedRatio * 200 + (1 - depthNorm) * 95;
    const gain = 0.095 + speedRatio * 0.075 + Math.min(0.065, pressureRatio * 0.045);
    this.ambientFilter.frequency.setTargetAtTime(freq, now, 0.11);
    this.ambientGain.gain.setTargetAtTime(gain, now, 0.11);

    if (speedRatio > 0.22 && now - this.lastBubbleTime > 0.14 - speedRatio * 0.07) {
      this.lastBubbleTime = now;
      if (Math.random() < 0.72) this.playBubblePop(0.38 + speedRatio * 0.5);
    }
    if (pressureRatio > 0.88 && now - this.lastCreakTime > 2.2) {
      this.lastCreakTime = now;
      this.playHullCreak(Math.min(1, (pressureRatio - 0.82) * 2.4));
    }
    // Stratum-adaptive environmental foley accents (zero music!)
    if (now - this.lastStratumEnvTime > 4.6) {
      this.lastStratumEnvTime = now;
      if (stratumIndex === 3 && Math.random() < 0.65) {
        this.playHullCreak(0.45); // Distant sunken freighter bulkhead groan
      } else if (stratumIndex === 4 && Math.random() < 0.7) {
        this.playThermalSteamHiss(0.38); // Deep hydrothermal fissure hiss
      }
    }
  }

  public stopAmbient(): void {
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
        this.ambientSource.disconnect();
      } catch {
        // ignore
      }
      this.ambientSource = null;
      this.ambientFilter = null;
      this.ambientGain = null;
    }
  }

  /** Tactile brass marine switch snap */
  public playSwitchClick(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.20, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, 0, 0.04);
  }

  /** Crisp rotary dial detent ratchet tick */
  public playRatchetTick(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.Q.value = 6.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, 0.1, 0.026);
  }

  /** Pure non-musical piezoelectric acoustic sonar ping + double deep canyon echo */
  public playSonarPing(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pulse = (delay: number, peak: number, dur: number, freq: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      osc.frequency.exponentialRampToValueAtTime(freq - 28, now + delay + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(peak, now + delay + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };
    pulse(0, 0.16, 0.44, 1520);
    pulse(0.30, 0.055, 0.36, 1505);
    pulse(0.62, 0.024, 0.28, 1490);
  }

  /** Layered hydraulic rotary rock-drilling crunch + mechanical motor thrum */
  public playDrillTick(isCrystal = false): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    if (now - this.lastDrillTime < 0.058) return;
    this.lastDrillTime = now;

    // Granular cutting grit
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isCrystal ? 1450 + Math.random() * 550 : 340 + Math.random() * 190, now);
    bp.Q.value = isCrystal ? 2.4 : 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.064);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, Math.random() * 1.1, 0.072);

    // Low hydraulic torque thrum
    if (this.brownBuf) {
      const m = this.ctx.createBufferSource();
      m.buffer = this.brownBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(140, now);
      const mg = this.ctx.createGain();
      mg.gain.setValueAtTime(0.14, now);
      mg.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      m.connect(lp);
      lp.connect(mg);
      mg.connect(this.ctx.destination);
      m.start(now, Math.random() * 0.9, 0.072);
    }
  }

  /** Multi-shard glassy mineral shatter cascade when breaking a geode */
  public playGeodeShatter(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    for (let k = 0; k < 3; k++) {
      const d = k * 0.038;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400 + k * 650 + Math.random() * 300, now + d);
      bp.Q.value = 12;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.19 - k * 0.04, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.085);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.ctx.destination);
      src.start(now + d, Math.random() * 0.8, 0.095);
    }
  }

  /** Crisp mineral crystal glass-clink transient on cargo hopper collection */
  public playCrystalCollect(streak = 0): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3200 + Math.min(1400, streak * 180) + Math.random() * 350, now);
    bp.Q.value = 18;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, Math.random() * 1.0, 0.09);
  }

  /** Single rising underwater air-bubble pop */
  public playBubblePop(intensity = 0.6): void {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 240 + Math.random() * 260;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.2, now + 0.048);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.036 * intensity, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.052);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.058);
  }

  /** Pressurized pneumatic air-release hiss for Emergency Ballast Purge */
  public playBallastPurge(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1150, now);
    hp.frequency.exponentialRampToValueAtTime(260, now + 0.62);
    hp.Q.value = 1.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, 0, 0.68);
  }

  /** Pneumatic harpoon / electro-torpedo breech launch */
  public playHarpoonFire(voltaic = false): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(voltaic ? 1400 : 680, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, 0, 0.18);
  }

  /** Heavy metallic steel hull clang when taking direct hit */
  public playHullImpactClang(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(160, now + 0.28);
    bp.Q.value = 8.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, 0.2, 0.32);
    this.playImpactExplosion(false);
  }

  /** Muffled deep-water cavitation explosion */
  public playImpactExplosion(heavy = false): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.brownBuf) return;
    const now = this.ctx.currentTime;
    const dur = heavy ? 0.62 : 0.26;
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(heavy ? 260 : 410, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.40 : 0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, Math.random() * 0.5, dur + 0.03);
  }

  /** Deep hydrodynamic pressure shift whoosh when crossing into a new stratum */
  public playStratumCross(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.brownBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(95, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.38);
    bp.frequency.exponentialRampToValueAtTime(80, now + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.90);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, 0, 0.95);
  }

  /** Metallic hull creak / pressure groan */
  public playHullCreak(intensity = 0.7): void {
    if (!this.sfxEnabled || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(210, now);
    bp.frequency.linearRampToValueAtTime(105, now + 0.42);
    bp.Q.value = 15;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16 * intensity, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, Math.random() * 0.8, 0.48);
  }

  /** Mechanical beacon dock latch & pneumatic seal clunk */
  public playDockLatch(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    for (const d of [0, 0.11, 0.21]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(d === 0 ? 480 : d < 0.15 ? 860 : 1240, now + d);
      bp.Q.value = 4.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.075);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.ctx.destination);
      src.start(now + d, 0, 0.085);
    }
  }

  /** Crisp high-pressure hydro-shield projectile deflection ping (non-musical resonant burst) */
  public playShieldDeflect(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.12);
    bp.Q.value = 10;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, 0, 0.15);
  }

  /** Heavy metallic shear & decompression vent when crushing a Boss Hardpoint Pod */
  public playHardpointBreak(): void {
    if (!this.sfxEnabled) return;
    this.playImpactExplosion(true);
    this.playThermalSteamHiss(0.75);
  }

  /** Filtered white-noise hydrothermal / boss overheat steam vent hiss */
  public playThermalSteamHiss(intensity = 0.6): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1650, now);
    hp.frequency.exponentialRampToValueAtTime(620, now + 0.55);
    hp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18 * intensity, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, Math.random() * 0.5, 0.6);
  }

  /** Drill Resonance Shatter hydraulic impact burst */
  public playResonanceShatter(): void {
    if (!this.sfxEnabled) return;
    this.playGeodeShatter();
    this.playImpactExplosion(false);
  }

  /** Deep industrial mechanical horn & hydraulic lock for Boss Entrance (100% non-musical foley) */
  public playBossIntroKlaxon(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.brownBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(118, now);
    bp.frequency.exponentialRampToValueAtTime(76, now + 0.72);
    bp.Q.value = 5.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, 0, 0.82);
    this.playHullCreak(0.85);
  }

  /** Heavy pneumatic press & capacitor discharge when forging an Apex Prototype Fusion */
  public playApexFusionForge(): void {
    if (!this.sfxEnabled) return;
    this.playDockLatch();
    this.playShieldDeflect();
    this.playThermalSteamHiss(0.75);
  }

  /** Pressurized extraction lock airlock seal release + bubble cascade */
  public playLockVaultComplete(): void {
    if (!this.sfxEnabled) return;
    this.playDockLatch();
    this.playBallastPurge();
    this.playCrystalCollect(5);
  }
}

export const foleyAudio = new FoleyAudioEngine();
