export type SoundProfile = 'flip' | 'watch' | 'wood';

interface TickOptions {
  profile: SoundProfile;
  volume: number;
  isEvenSecond: boolean;
  extraFlips?: number;
}

class ClockAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-10, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.002, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.08, this.ctx.currentTime);
      this.compressor.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Subtle high-frequency crispness with slight warmth
      data[i] = (white + 0.15 * lastOut) / 1.15;
      lastOut = data[i];
    }
    return buffer;
  }

  public async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === 'running';
  }

  public isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  private getOutputNode(): AudioNode | null {
    return this.compressor ?? this.ctx?.destination ?? null;
  }

  private triggerNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    gainAmount: number
  ) {
    if (!this.noiseBuffer) return;
    const output = this.getOutputNode();
    if (!output) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0001, gainAmount),
      startTime + 0.0015
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(output);

    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  private triggerBodyPulse(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainAmount: number
  ) {
    const output = this.getOutputNode();
    if (!output) return;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      startTime + duration
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0001, gainAmount),
      startTime + 0.0015
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(output);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  public playTick({ profile, volume, isEvenSecond, extraFlips = 0 }: TickOptions) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.004;
    const v = Math.min(1, Math.max(0, volume));

    if (profile === 'flip') {
      // Stage 1: Crisp escapement release
      this.triggerNoiseBurst(
        ctx,
        now,
        0.018,
        'bandpass',
        isEvenSecond ? 2550 : 2050,
        2.3,
        0.72 * v
      );
      this.triggerNoiseBurst(
        ctx,
        now,
        0.009,
        'highpass',
        3600,
        0.8,
        0.3 * v
      );
      this.triggerBodyPulse(
        ctx,
        now,
        'triangle',
        isEvenSecond ? 340 : 285,
        88,
        0.026,
        0.34 * v
      );

      // Stage 2: Split-flap card landing on stop-pin (+27ms)
      this.triggerNoiseBurst(
        ctx,
        now + 0.027,
        0.022,
        'bandpass',
        isEvenSecond ? 1580 : 1420,
        1.7,
        0.46 * v
      );
      this.triggerBodyPulse(
        ctx,
        now + 0.027,
        'sine',
        210,
        74,
        0.024,
        0.22 * v
      );
    } else if (profile === 'watch') {
      // Horological brass lever escapement double-impulse
      this.triggerNoiseBurst(
        ctx,
        now,
        0.008,
        'highpass',
        4200,
        1.1,
        0.45 * v
      );
      this.triggerBodyPulse(
        ctx,
        now,
        'sine',
        isEvenSecond ? 3200 : 2800,
        isEvenSecond ? 2400 : 2100,
        0.01,
        0.16 * v
      );

      // Secondary banking-pin micro-impulse (+7ms)
      this.triggerNoiseBurst(
        ctx,
        now + 0.007,
        0.011,
        'bandpass',
        isEvenSecond ? 4700 : 4100,
        3.2,
        0.58 * v
      );
      this.triggerBodyPulse(
        ctx,
        now + 0.007,
        'triangle',
        isEvenSecond ? 1480 : 1260,
        840,
        0.014,
        0.18 * v
      );
    } else {
      // Cozy Clockmaker Woodblock
      this.triggerNoiseBurst(
        ctx,
        now,
        0.011,
        'bandpass',
        1850,
        1.8,
        0.32 * v
      );
      const baseFreq = isEvenSecond ? 740 : 590;
      this.triggerBodyPulse(
        ctx,
        now,
        'sine',
        baseFreq,
        baseFreq * 0.91,
        0.054,
        0.48 * v
      );
      this.triggerBodyPulse(
        ctx,
        now,
        'triangle',
        baseFreq * 1.5,
        baseFreq * 1.38,
        0.025,
        0.14 * v
      );
    }

    // Extra cascading card slaps when minutes, hours, or days also flip
    const cascades = Math.min(extraFlips, 3);
    for (let i = 0; i < cascades; i++) {
      const offset = 0.056 + i * 0.036;
      this.triggerNoiseBurst(
        ctx,
        now + offset,
        0.019,
        'bandpass',
        1750 - i * 180,
        1.8,
        0.34 * v
      );
      this.triggerBodyPulse(
        ctx,
        now + offset,
        'triangle',
        260 - i * 25,
        85,
        0.022,
        0.18 * v
      );
    }
  }

  private playBellNote(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    gainAmount: number
  ) {
    const output = this.getOutputNode();
    if (!output) return;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const gain1 = ctx.createGain();
    gain1.gain.setValueAtTime(0.0001, startTime);
    gain1.gain.linearRampToValueAtTime(gainAmount, startTime + 0.012);
    gain1.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const gain2 = ctx.createGain();
    gain2.gain.setValueAtTime(0.0001, startTime);
    gain2.gain.linearRampToValueAtTime(gainAmount * 0.22, startTime + 0.008);
    gain2.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.6);

    osc1.connect(gain1);
    osc2.connect(gain2);
    gain1.connect(output);
    gain2.connect(output);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.02);
    osc2.stop(startTime + duration + 0.02);
  }

  public playMinuteChime(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.02;
    const v = Math.min(1, Math.max(0, volume)) * 0.22;
    this.playBellNote(ctx, 783.99, now, 0.55, v); // G5
    this.playBellNote(ctx, 1046.5, now + 0.14, 0.75, v); // C6
  }

  public playMidnightFanfare(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.03;
    const v = Math.min(1, Math.max(0, volume)) * 0.28;
    const notes = [
      { freq: 523.25, delay: 0.0, dur: 0.7 }, // C5
      { freq: 659.25, delay: 0.12, dur: 0.7 }, // E5
      { freq: 783.99, delay: 0.24, dur: 0.7 }, // G5
      { freq: 987.77, delay: 0.36, dur: 0.8 }, // B5
      { freq: 1046.5, delay: 0.48, dur: 1.2 }, // C6
      { freq: 1318.51, delay: 0.66, dur: 1.4 }, // E6
      { freq: 1567.98, delay: 0.84, dur: 1.8 }, // G6
    ];

    for (const n of notes) {
      this.playBellNote(ctx, n.freq, now + n.delay, n.dur, v);
    }
  }
}

export const clockAudio = new ClockAudioEngine();
