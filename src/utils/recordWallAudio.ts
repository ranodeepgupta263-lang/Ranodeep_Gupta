import { deriveGrooveParams } from './recordWallMath';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Pure Web Audio API vinyl groove synthesizer (no audio files):
 * - Soft vinyl crackle (sparse clicks in filtered noise)
 * - Quiet three-note triangle pad
 * - Gentle plucked sine arpeggio on a six-note scale
 * Root note, note order, and tempo derived from shelf position.
 * Fades in over 1.2s, fades out over 0.25s.
 */
export class RecordWallAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crackleSource: AudioBufferSourceNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private arpTimer: number | null = null;
  private stopTimer: number | null = null;
  private active = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public start(shelfIndex: number): void {
    this.stopImmediate();
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.active = true;
    const now = ctx.currentTime;
    const params = deriveGrooveParams(shelfIndex);

    // Master gain: fades in over 1.2 s
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.32, now + 1.2);
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Soft vinyl crackle (looping 3s noise buffer with sparse micro-clicks)
    const sampleRate = ctx.sampleRate;
    const bufferLen = sampleRate * 3;
    const crackleBuf = ctx.createBuffer(1, bufferLen, sampleRate);
    const data = crackleBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferLen; i++) {
      // Gentle filtered hiss
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      let sample = lastOut * 0.06;
      // Sparse vinyl surface clicks
      const roll = Math.random();
      if (roll > 0.99945) {
        sample += (Math.random() * 2 - 1) * 0.42;
      } else if (roll < 0.00025) {
        sample += (Math.random() * 2 - 1) * 0.22;
      }
      data[i] = sample;
    }

    const crackleSrc = ctx.createBufferSource();
    crackleSrc.buffer = crackleBuf;
    crackleSrc.loop = true;

    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.setValueAtTime(2200, now);
    crackleFilter.Q.setValueAtTime(0.75, now);

    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.24, now);

    crackleSrc.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(master);
    crackleSrc.start(now);
    this.crackleSource = crackleSrc;

    // 2. Quiet three-note triangle pad
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(680, now);
    padFilter.Q.setValueAtTime(0.5, now);

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.085, now);
    padFilter.connect(padGain);
    padGain.connect(master);

    this.padOscs = params.padSemitones.map((semi, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const freq = midiToFreq(params.rootMidi + semi);
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((i - 1) * 4.5, now);
      osc.connect(padFilter);
      osc.start(now);
      return osc;
    });

    // 3. Gentle plucked sine arpeggio on a six-note scale
    const stepMs = Math.round((60 / params.bpm / 2) * 1000); // eighth notes
    let stepCursor = 0;

    const triggerPluck = () => {
      if (!this.active || !this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const scaleIdx = params.arpOrder[stepCursor % params.arpOrder.length];
      const octaveLift = stepCursor % 12 === 9 ? 24 : 12;
      const midi = params.rootMidi + octaveLift + params.scaleSemitones[scaleIdx];
      stepCursor++;

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.11, t + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.9);
    };

    triggerPluck();
    this.arpTimer = window.setInterval(triggerPluck, stepMs);
  }

  /** Fade out smoothly over 0.25 s, then tear down nodes */
  public stop(): void {
    if (!this.active) return;
    this.active = false;

    if (this.arpTimer !== null) {
      window.clearInterval(this.arpTimer);
      this.arpTimer = null;
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      const gain = this.masterGain;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
      } catch {
        // Ignore scheduling errors on closed context
      }
      const crackle = this.crackleSource;
      const oscs = this.padOscs;
      this.crackleSource = null;
      this.padOscs = [];
      this.masterGain = null;

      this.stopTimer = window.setTimeout(() => {
        this.teardownNodes(crackle, oscs, gain);
        this.stopTimer = null;
      }, 280);
    } else {
      this.stopImmediate();
    }
  }

  private stopImmediate(): void {
    this.active = false;
    if (this.arpTimer !== null) {
      window.clearInterval(this.arpTimer);
      this.arpTimer = null;
    }
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    this.teardownNodes(this.crackleSource, this.padOscs, this.masterGain);
    this.crackleSource = null;
    this.padOscs = [];
    this.masterGain = null;
  }

  private teardownNodes(
    crackle: AudioBufferSourceNode | null,
    oscs: OscillatorNode[],
    gain: GainNode | null
  ): void {
    try {
      crackle?.stop();
      crackle?.disconnect();
    } catch {
      // already stopped
    }
    for (const osc of oscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // already stopped
      }
    }
    try {
      gain?.disconnect();
    } catch {
      // already disconnected
    }
  }

  public dispose(): void {
    this.stopImmediate();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
