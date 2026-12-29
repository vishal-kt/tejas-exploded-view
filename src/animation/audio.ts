import type { SoundCueType } from '../parts/types';

/**
 * Pure WebAudio procedural sound synthesizer for mechanical assembly clicks,
 * pneumatic locks, and subtle filtered air whooshes.
 * Disabled by default; AudioContext is only initialized after explicit user opt-in.
 */
export class MechanicalAudioSynth {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;
  private lastCueTime = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.ensureContext();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      // Pre-generate 0.5s white noise buffer for air whoosh / pneumatic release
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 0.5, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public trigger(cue: SoundCueType): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Prevent audio saturation during rapid rib/petal cascades
    if (now - this.lastCueTime < 0.045) return;
    this.lastCueTime = now;

    if (cue === 'lock') {
      this.playMetallicClick(ctx, now, 1180, 0.035);
    } else if (cue === 'heavy') {
      this.playHeavySnap(ctx, now);
    } else if (cue === 'whoosh') {
      this.playWhoosh(ctx, now, 0.18, 0.05);
    } else if (cue === 'glass') {
      this.playGlassSeal(ctx, now);
    }
  }

  private playMetallicClick(ctx: AudioContext, t: number, freq: number, gainAmt: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.42, t + 0.055);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(gainAmt, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  private playHeavySnap(ctx: AudioContext, t: number): void {
    // Low hydraulic seat thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);

    // Crisp metallic latch overtone
    this.playMetallicClick(ctx, t + 0.01, 1520, 0.045);
  }

  private playWhoosh(ctx: AudioContext, t: number, dur: number, gainAmt: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.exponentialRampToValueAtTime(1100, t + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(gainAmt, t + dur * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private playGlassSeal(ctx: AudioContext, t: number): void {
    this.playWhoosh(ctx, t, 0.28, 0.045);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(840, t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.34);

    gain.gain.setValueAtTime(0.001, t + 0.14);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t + 0.14);
    osc.stop(t + 0.38);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
