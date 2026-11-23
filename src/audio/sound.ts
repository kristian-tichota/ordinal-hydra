import { CUES, type Cue, SOUND, VOICES, type VoiceId } from "../config/sound";
import { render, stepHz } from "./synth";

const CUE_IDS = Object.keys(CUES) as Cue[];
const CUE_INDEX = new Map(CUE_IDS.map((c, i) => [c, i]));
const STARTUP_MS = 1000;

/** Plays the cues of `CUES` through one compressed bus once a gesture has unlocked audio. */
class Sound {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private readonly buffers = new Map<VoiceId, AudioBuffer>();
  private readonly last = new Float64Array(CUE_IDS.length).fill(-Infinity);
  private readonly ends = new Float64Array(SOUND.voices);
  private level: number = SOUND.levels[2];
  private openedAt = 0;

  /** Creates or resumes the audio context; MUST run inside a user gesture. */
  unlock = (): void => {
    if (this.level === 0 || typeof AudioContext === "undefined") return;
    if (!this.ctx) this.open();
    else if (this.ctx.state === "suspended") void this.ctx.resume();
  };

  setLevel(index: number): void {
    this.level = SOUND.levels[index] ?? SOUND.levels[2];
    if (this.bus) this.bus.gain.value = this.level;
  }

  /** Plays a cue at screen x, raised by `shift` scale steps and scaled by `gain`. */
  play(cue: Cue, x = NaN, shift = 0, gain = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.bus || this.level === 0 || document.hidden) return;
    if (ctx.state !== "running" && performance.now() - this.openedAt > STARTUP_MS) return;
    const now = ctx.currentTime;
    const i = CUE_INDEX.get(cue)!;
    if (now - this.last[i]! < (cue === "count" ? SOUND.countGap : SOUND.gap)) return;
    this.last[i] = now;
    const pan = Number.isFinite(x) ? Math.max(-1, Math.min(1, (x / window.innerWidth) * 2 - 1)) * SOUND.pan : 0;
    for (const [voice, step, g, delay] of CUES[cue]) this.note(voice, step + shift, g * gain, pan, now + delay);
  }

  private open(): void {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    const bus = ctx.createGain();
    bus.gain.value = this.level;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -18;
    limit.knee.value = 12;
    limit.ratio.value = 4;
    limit.attack.value = 0.003;
    limit.release.value = 0.2;
    bus.connect(limit).connect(ctx.destination);
    for (const id of Object.keys(VOICES) as VoiceId[]) {
      const data = render(VOICES[id], ctx.sampleRate);
      const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buf.copyToChannel(data, 0);
      this.buffers.set(id, buf);
    }
    this.ctx = ctx;
    this.bus = bus;
    this.openedAt = performance.now();
  }

  private note(id: VoiceId, step: number, gain: number, pan: number, at: number): void {
    const ctx = this.ctx!;
    const voice = VOICES[id];
    const buffer = this.buffers.get(id)!;
    const rate = stepHz(step) / stepHz(voice.ref);
    let slot = -1;
    for (let k = 0; k < this.ends.length; k++) if (this.ends[k]! <= at) slot = k;
    if (slot < 0) return;
    this.ends[slot] = at + buffer.duration / rate;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const amp = ctx.createGain();
    amp.gain.value = voice.gain * gain;
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    src.connect(amp).connect(side).connect(this.bus!);
    src.start(at);
  }
}

export const sound = new Sound();
