// our own little synth and a soft tune. nothing is loaded and nothing is recorded: every sound is
// drawn when it is wanted, audio starts on a touch, and with sound and music off no audio is made.

export type Cue = "tap" | "build" | "upgrade" | "sell" | "shot" | "poof" | "snack" | "wave" | "cleared" | "win" | "lost" | "nope";

type Wave = OscillatorType;
interface Blip { at: number; wave: Wave; from: number; to?: number; length: number; level: number }

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const bell = (at: number, midi: number, level = 0.12, length = 0.35): Blip[] => [
  { at, wave: "sine", from: hz(midi), length, level },
  { at, wave: "triangle", from: hz(midi + 12), length: length * 0.5, level: level * 0.3 },
];
// a pentatonic run, so poofs in a row always sound friendly together
const STEPS = [72, 74, 76, 79, 81, 84, 86, 88];
// the tune: two bars that go round, in the same notes
const TUNE = [72, 76, 79, 76, 74, 79, 81, 79, 72, 76, 79, 84, 81, 79, 76, 74];
const BASS = [48, 48, 55, 55, 50, 50, 55, 55];
const BEAT = 0.3;

export function createSound(sound: boolean, music: boolean) {
  let soundOn = sound, musicOn = music, hidden = false, step = 0;
  /** the tune only plays while a game is being played, never on the menu or behind a sheet */
  let scene = false;
  let ctx: AudioContext | null = null;
  let fx: GainNode | null = null, tune: GainNode | null = null;
  let beat = 0, nextAt = 0, timer: ReturnType<typeof setInterval> | undefined;
  const last = new Map<Cue, number>();

  const cues: Record<Cue, () => Blip[]> = {
    tap: () => [{ at: 0, wave: "triangle", from: 660, to: 560, length: 0.06, level: 0.06 }],
    build: () => [0, 7, 12].flatMap((s, i) => bell(i * 0.06, 67 + s, 0.1, 0.25)),
    upgrade: () => [0, 4, 7, 12, 16].flatMap((s, i) => bell(i * 0.05, 72 + s, 0.09, 0.25)),
    sell: () => [{ at: 0, wave: "sine", from: 880, to: 1320, length: 0.12, level: 0.07 }, { at: 0.08, wave: "sine", from: 1320, length: 0.12, level: 0.05 }],
    shot: () => [{ at: 0, wave: "sine", from: 520, to: 380, length: 0.05, level: 0.025 }],
    poof: () => bell(0, STEPS[step++ % STEPS.length], 0.07, 0.22),
    snack: () => [{ at: 0, wave: "triangle", from: 300, to: 240, length: 0.14, level: 0.06 }, { at: 0.12, wave: "triangle", from: 260, to: 220, length: 0.14, level: 0.05 }],
    wave: () => [0, 5, 9].flatMap((s, i) => bell(i * 0.1, 67 + s, 0.09, 0.3)),
    cleared: () => [0, 4, 7].flatMap((s, i) => bell(i * 0.08, 72 + s, 0.09, 0.35)),
    win: () => [0, 4, 7, 12, 7, 12, 16, 19, 24].flatMap((s, i) => bell(i * 0.12, 60 + s, 0.11, 0.6)),
    lost: () => [7, 4, 0].flatMap((s, i) => bell(i * 0.18, 64 + s, 0.08, 0.5)),
    nope: () => [{ at: 0, wave: "sine", from: 260, to: 210, length: 0.14, level: 0.06 }],
  };

  function blip(out: GainNode, b: Blip, when: number) {
    if (!ctx) return;
    const end = when + b.length;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(b.level, when + Math.min(0.012, b.length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(out);
    const osc = ctx.createOscillator();
    osc.type = b.wave;
    osc.frequency.setValueAtTime(b.from, when);
    if (b.to) osc.frequency.exponentialRampToValueAtTime(b.to, end);
    osc.connect(gain);
    osc.onended = () => gain.disconnect();
    osc.start(when);
    osc.stop(end + 0.02);
  }

  function ensure() {
    if (ctx || (!soundOn && !musicOn)) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      ctx = new Ctor();
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -16;
      limit.ratio.value = 8;
      limit.connect(ctx.destination);
      fx = ctx.createGain();
      fx.connect(limit);
      tune = ctx.createGain();
      tune.gain.value = 0.5;
      tune.connect(limit);
    } catch {
      ctx = null;
    }
  }

  // the tune is laid down a little ahead of time, a few notes at once
  function schedule() {
    if (!ctx || !tune || !musicOn || !scene || hidden || ctx.state !== "running") return;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
    while (nextAt < ctx.currentTime + 0.4) {
      const n = beat % TUNE.length;
      blip(tune, { at: 0, wave: "triangle", from: hz(TUNE[n]), length: BEAT * 0.9, level: 0.035 }, nextAt);
      if (n % 2 === 0) blip(tune, { at: 0, wave: "sine", from: hz(BASS[(n / 2) % BASS.length]), length: BEAT * 1.8, level: 0.05 }, nextAt);
      nextAt += BEAT;
      beat++;
    }
  }
  function tuneTimer() {
    const want = musicOn && scene && !hidden && !!ctx;
    if (want && !timer) timer = setInterval(schedule, 120);
    if (!want && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  function settle() {
    if (!ctx) return;
    if (hidden || (!soundOn && !musicOn)) void ctx.suspend().catch(() => {});
    else void ctx.resume().catch(() => {});
    tuneTimer();
  }

  return {
    /** call from a touch: the browser only lets audio start inside one */
    wake() {
      if (hidden || (!soundOn && !musicOn)) return;
      ensure();
      if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
      tuneTimer();
    },
    play(cue: Cue) {
      if (!soundOn || hidden || !ctx || !fx || ctx.state !== "running") return;
      const now = ctx.currentTime;
      if (now - (last.get(cue) ?? -1) < (cue === "shot" ? 0.09 : 0.045)) return;
      last.set(cue, now);
      for (const b of cues[cue]()) blip(fx, b, now + b.at);
    },
    set(next: { sound?: boolean; music?: boolean }) {
      if (next.sound !== undefined) soundOn = next.sound;
      if (next.music !== undefined) musicOn = next.music;
      if (soundOn || musicOn) this.wake();
      settle();
    },
    /** whether a game is on screen and running, which is when the tune may play */
    setScene(playing: boolean) {
      scene = playing;
      tuneTimer();
    },
    setHidden(value: boolean) {
      hidden = value;
      settle();
    },
    dispose() {
      if (timer) clearInterval(timer);
      timer = undefined;
      void ctx?.close().catch(() => {});
      ctx = null;
    },
  };
}
export type Sound = ReturnType<typeof createSound>;
