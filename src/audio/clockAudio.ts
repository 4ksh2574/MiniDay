export type SoundProfile = 'doomsday' | 'flip' | 'watch' | 'wood';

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

    if (profile === 'doomsday') {
      // Exact Doomsday Clock tick-tock: heavy sub-bass horological thud + crisp brass escapement click
      this.triggerBodyPulse(
        ctx,
        now,
        'sine',
        isEvenSecond ? 124 : 108,
        isEvenSecond ? 44 : 39,
        0.088,
        0.62 * v
      );
      this.triggerNoiseBurst(
        ctx,
        now,
        0.014,
        'bandpass',
        isEvenSecond ? 2450 : 1980,
        2.5,
        0.68 * v
      );
      this.triggerNoiseBurst(
        ctx,
        now,
        0.007,
        'highpass',
        3900,
        0.9,
        0.28 * v
      );

      // Resonant dark metallic chamber ring + mechanical stop-pin settle (+16ms)
      this.triggerBodyPulse(
        ctx,
        now + 0.012,
        'triangle',
        isEvenSecond ? 415 : 370,
        isEvenSecond ? 392 : 349,
        0.075,
        0.15 * v
      );
      this.triggerNoiseBurst(
        ctx,
        now + 0.018,
        0.018,
        'bandpass',
        isEvenSecond ? 1420 : 1260,
        1.9,
        0.34 * v
      );
    } else if (profile === 'flip') {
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

  public playBirthdayMelody(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.04;
    const v = Math.min(1, Math.max(0, volume)) * 0.26;

    // Happy Birthday in F Major (celesta / music-box notes)
    const melody: { freq: number; beat: number; dur: number }[] = [
      // Phrase 1: Happy birthday to you
      { freq: 523.25, beat: 0.0, dur: 0.32 }, // C5
      { freq: 523.25, beat: 0.28, dur: 0.22 }, // C5
      { freq: 587.33, beat: 0.52, dur: 0.52 }, // D5
      { freq: 523.25, beat: 1.05, dur: 0.52 }, // C5
      { freq: 698.46, beat: 1.58, dur: 0.52 }, // F5
      { freq: 659.25, beat: 2.12, dur: 0.95 }, // E5

      // Phrase 2: Happy birthday to you
      { freq: 523.25, beat: 3.15, dur: 0.32 }, // C5
      { freq: 523.25, beat: 3.43, dur: 0.22 }, // C5
      { freq: 587.33, beat: 3.67, dur: 0.52 }, // D5
      { freq: 523.25, beat: 4.2, dur: 0.52 }, // C5
      { freq: 783.99, beat: 4.73, dur: 0.52 }, // G5
      { freq: 698.46, beat: 5.27, dur: 0.95 }, // F5

      // Phrase 3: Happy birthday dear you
      { freq: 523.25, beat: 6.3, dur: 0.32 }, // C5
      { freq: 523.25, beat: 6.58, dur: 0.22 }, // C5
      { freq: 1046.5, beat: 6.82, dur: 0.52 }, // C6
      { freq: 880.0, beat: 7.35, dur: 0.52 }, // A5
      { freq: 698.46, beat: 7.88, dur: 0.45 }, // F5
      { freq: 659.25, beat: 8.35, dur: 0.45 }, // E5
      { freq: 587.33, beat: 8.82, dur: 0.85 }, // D5

      // Phrase 4: Happy birthday to you!
      { freq: 932.33, beat: 9.75, dur: 0.32 }, // Bb5
      { freq: 932.33, beat: 10.03, dur: 0.22 }, // Bb5
      { freq: 880.0, beat: 10.27, dur: 0.52 }, // A5
      { freq: 698.46, beat: 10.8, dur: 0.52 }, // F5
      { freq: 783.99, beat: 11.33, dur: 0.52 }, // G5
      { freq: 698.46, beat: 11.88, dur: 1.5 }, // F5
    ];

    for (const n of melody) {
      this.playBellNote(ctx, n.freq, now + n.beat, n.dur, v);
    }

    // Warm final F-major chord shimmer
    this.playBellNote(ctx, 349.23, now + 11.88, 1.8, v * 0.55); // F4
    this.playBellNote(ctx, 440.0, now + 11.92, 1.8, v * 0.45); // A4
    this.playBellNote(ctx, 523.25, now + 11.96, 1.8, v * 0.45); // C5
  }

  public playHeartTap(step: number, total: number, volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.005;
    const v = Math.min(1, Math.max(0, volume)) * 0.22;
    const scale = [
      523.25, // C5
      587.33, // D5
      659.25, // E5
      698.46, // F5
      783.99, // G5
      880.0, // A5
      987.77, // B5
      1046.5, // C6
    ];
    const progress = Math.min(1, Math.max(0, step / Math.max(1, total)));
    const idx = Math.min(
      scale.length - 1,
      Math.floor(progress * (scale.length - 1))
    );
    const freq = scale[idx] * (0.98 + (step % 4) * 0.015);
    this.playBellNote(ctx, freq, now, 0.24, v);
  }

  public playHeartComplete(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.01;
    const v = Math.min(1, Math.max(0, volume)) * 0.28;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this.playBellNote(ctx, f, now + i * 0.07, 0.55, v);
    });
  }

  public playCandleBlow(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.005;
    const v = Math.min(1, Math.max(0, volume));

    // Soft breath whoosh via filtered noise
    this.triggerNoiseBurst(ctx, now, 0.22, 'bandpass', 620, 1.1, 0.35 * v);
    this.triggerBodyPulse(ctx, now + 0.04, 'sine', 480, 260, 0.09, 0.14 * v);
  }

  public playCardOpen(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.01;
    const v = Math.min(1, Math.max(0, volume));
    this.triggerNoiseBurst(ctx, now, 0.09, 'highpass', 2200, 0.8, 0.14 * v);
    this.playBellNote(ctx, 698.46, now + 0.04, 0.45, 0.2 * v);
    this.playBellNote(ctx, 880.0, now + 0.12, 0.55, 0.2 * v);
    this.playBellNote(ctx, 1046.5, now + 0.21, 0.75, 0.24 * v);
  }

  public playMagicShopChime(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.01;
    const v = Math.min(1, Math.max(0, volume)) * 0.22;
    const notes = [587.33, 739.99, 880.0, 1108.73, 1318.51]; // D major 9 dreamy sparkle
    notes.forEach((f, i) => {
      this.playBellNote(ctx, f, now + i * 0.08, 0.7, v);
    });
  }

  public playFinalHourChime(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.02;
    const v = Math.min(1, Math.max(0, volume)) * 0.24;
    // Gentle 11 PM anticipation chime (warm lavender celesta chord)
    const notes = [
      { freq: 523.25, delay: 0.0, dur: 0.75 },
      { freq: 659.25, delay: 0.14, dur: 0.75 },
      { freq: 783.99, delay: 0.28, dur: 0.85 },
      { freq: 987.77, delay: 0.42, dur: 1.05 },
      { freq: 1174.66, delay: 0.56, dur: 1.3 },
    ];
    for (const n of notes) {
      this.playBellNote(ctx, n.freq, now + n.delay, n.dur, v);
    }
  }

  public playFireworkBurst(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.008;
    const v = Math.min(1, Math.max(0, volume));

    // Soft celebratory shell pop + high crackle shimmer
    this.triggerBodyPulse(ctx, now, 'sine', 190, 52, 0.16, 0.26 * v);
    this.triggerNoiseBurst(ctx, now + 0.01, 0.22, 'bandpass', 1450, 0.9, 0.26 * v);
    this.triggerNoiseBurst(ctx, now + 0.05, 0.24, 'highpass', 3800, 1.1, 0.16 * v);

    // Sparkling high starlight bells
    const sparkles = [1318.51, 1567.98, 2093.0];
    sparkles.forEach((f, i) => {
      this.playBellNote(ctx, f, now + 0.04 + i * 0.05, 0.36, 0.12 * v);
    });
  }

  public playGrandMidnightFanfare(volume: number) {
    if (volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.03;
    const v = Math.min(1, Math.max(0, volume)) * 0.26;
    const notes = [
      { freq: 523.25, delay: 0.0, dur: 0.9 }, // C5
      { freq: 659.25, delay: 0.11, dur: 0.9 }, // E5
      { freq: 783.99, delay: 0.22, dur: 0.95 }, // G5
      { freq: 987.77, delay: 0.33, dur: 1.0 }, // B5
      { freq: 1046.5, delay: 0.45, dur: 1.25 }, // C6
      { freq: 1318.51, delay: 0.62, dur: 1.4 }, // E6
      { freq: 1567.98, delay: 0.78, dur: 1.6 }, // G6
      { freq: 2093.0, delay: 0.98, dur: 2.0 }, // C7
    ];

    for (const n of notes) {
      this.playBellNote(ctx, n.freq, now + n.delay, n.dur, v);
    }

    // Celebratory firework pop accent
    this.triggerBodyPulse(ctx, now + 0.45, 'sine', 180, 50, 0.18, 0.22 * v);
    this.triggerNoiseBurst(ctx, now + 0.47, 0.24, 'highpass', 2600, 0.9, 0.18 * v);
  }
}

export const clockAudio = new ClockAudioEngine();
