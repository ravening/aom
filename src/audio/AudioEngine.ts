/**
 * All sound and music. Music is composed and played live in the browser with the
 * Web Audio system, so there are no audio files to load.
 *
 * The instruments are simple synthesised sounds: a lyre-like pluck for the melody,
 * a soft low drone underneath, and a short wooden click for buttons.
 */
import { Rng } from "../sim/rng";

export type MusicStyle = "menu" | "calm" | "battle";

/** D dorian mode, in semitones above the keynote D. */
const MODE = [0, 2, 3, 5, 7, 9, 10];
const KEYNOTE = 146.83; // D3

/** A melody phrase: pairs of scale step and length in beats. Step null is a rest. */
type Phrase = ReadonlyArray<readonly [step: number | null, beats: number]>;

const PHRASES: Record<MusicStyle, ReadonlyArray<Phrase>> = {
  menu: [
    [[4, 1], [5, 0.5], [6, 0.5], [5, 1], [4, 1], [3, 0.5], [2, 0.5], [3, 1], [4, 1], [null, 1]],
    [[7, 1.5], [6, 0.5], [5, 1], [4, 1], [3, 1], [2, 1], [1, 0.5], [2, 0.5], [0, 1]],
    [[2, 1], [3, 0.5], [4, 0.5], [5, 1], [6, 1], [7, 1.5], [6, 0.5], [5, 1], [4, 1]],
    [[0, 1], [2, 1], [4, 1], [3, 0.5], [2, 0.5], [1, 1], [null, 0.5], [2, 0.5], [0, 1], [null, 1]],
  ],
  calm: [
    [[0, 1], [2, 1], [4, 1], [5, 1], [4, 1], [3, 1], [2, 2]],
    [[4, 1], [5, 1], [6, 2], [5, 1], [4, 1], [3, 2]],
    [[6, 1], [7, 1], [6, 1], [5, 1], [4, 2], [2, 2]],
    [[3, 1], [4, 1], [3, 1], [2, 1], [1, 2], [0, 2]],
  ],
  battle: [
    [[0, 0.5], [0, 0.5], [4, 0.5], [0, 0.5], [5, 0.5], [4, 0.5], [2, 1]],
    [[0, 0.5], [0, 0.5], [6, 0.5], [5, 0.5], [4, 0.5], [3, 0.5], [2, 1]],
    [[7, 0.5], [6, 0.5], [5, 0.5], [4, 0.5], [5, 0.5], [6, 0.5], [7, 1]],
    [[4, 0.5], [4, 0.5], [3, 0.5], [3, 0.5], [2, 0.5], [2, 0.5], [0, 1]],
  ],
};

/** Order the phrases are played in, so the tune repeats with small changes. */
const PHRASE_ORDER = [0, 1, 2, 3, 0, 1, 3, 2];
const BEATS_PER_SECOND: Record<MusicStyle, number> = { menu: 1.1, calm: 0.85, battle: 1.5 };

export class AudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private soundBus: GainNode | null = null;
  private drone: { stop: () => void } | null = null;

  private style: MusicStyle = "menu";
  private musicEnabled = true;
  private musicVolume = 0.6;
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private phrasePosition = 0;
  private notePosition = 0;
  private readonly rng = new Rng(177);

  /**
   * Browsers only allow sound after the player has clicked or pressed a key.
   * Call this from a click handler.
   */
  unlock(): void {
    if (this.context) {
      if (this.context.state === "suspended") void this.context.resume();
      return;
    }
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    this.context = context;

    this.master = context.createGain();
    this.master.gain.value = 0.9;

    // A soft echo, so the plucked notes ring out in an open hall.
    const echo = context.createConvolver();
    echo.buffer = createEcho(context, 2.4);
    const echoGain = context.createGain();
    echoGain.gain.value = 0.38;

    this.musicBus = context.createGain();
    this.musicBus.gain.value = 0;
    this.musicBus.connect(this.master);
    this.musicBus.connect(echo);
    echo.connect(echoGain);
    echoGain.connect(this.master);

    this.soundBus = context.createGain();
    this.soundBus.gain.value = 0.7;
    this.soundBus.connect(this.master);

    this.master.connect(context.destination);
  }

  get ready(): boolean {
    return this.context !== null;
  }

  get isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  /** Turns music on or off with a short fade. */
  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicBus && this.context) {
      fadeGain(this.musicBus.gain, enabled ? this.musicVolume * 0.55 : 0, this.context.currentTime, 0.8);
    }
    if (enabled) this.startMusic(this.style);
  }

  /** Sets the overall loudness from 0 to 1. */
  setVolume(volume: number): void {
    if (this.master) this.master.gain.value = Math.min(1, Math.max(0, volume));
  }

  /** Sets the music loudness from 0 to 1 (the settings slider). */
  setMusicVolume(volume: number): void {
    this.musicVolume = Math.min(1, Math.max(0, volume));
    if (this.musicBus && this.context && this.musicEnabled) {
      fadeGain(this.musicBus.gain, this.musicVolume * 0.55, this.context.currentTime, 0.15);
    }
  }

  /** Sets the sound-effects loudness from 0 to 1 (the settings slider). */
  setSoundVolume(volume: number): void {
    if (this.soundBus) this.soundBus.gain.value = Math.min(1, Math.max(0, volume)) * 0.7;
  }

  /** Starts (or changes) the music. Safe to call again with the same style. */
  startMusic(style: MusicStyle): void {
    if (!this.context || !this.musicBus) return;
    if (this.schedulerId !== null && style === this.style) return;

    const changing = this.schedulerId !== null;
    this.style = style;
    this.phrasePosition = 0;
    this.notePosition = 0;

    if (changing) {
      // Fade the old tune out before the new one begins.
      const now = this.context.currentTime;
      fadeGain(this.musicBus.gain, 0, now, 1.2);
      this.nextNoteTime = now + 1.6;
    } else {
      this.nextNoteTime = this.context.currentTime + 0.15;
      if (this.musicEnabled) fadeGain(this.musicBus.gain, this.musicVolume * 0.55, this.nextNoteTime, 1.5);
    }
    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(this.schedule, 120);
    }
    this.restartDrone();
  }

  /** Stops the music completely. */
  stopMusic(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.drone?.stop();
    this.drone = null;
  }

  /**
   * A short voice-like call when a unit acknowledges an order.
   * "select" and "move" are quick rising chirps, "error" a low buzz,
   * "chat" a soft two-tone ping.
   */
  playAck(kind: "select" | "move" | "error" | "chat"): void {
    const context = this.context;
    if (!context || !this.soundBus) return;
    const now = context.currentTime;

    if (kind === "chat") {
      this.twoTone(now, 620, 880, 0.07, 0.16);
      return;
    }
    const [from, to, seconds, volume] =
      kind === "select"
        ? [420, 640, 0.1, 0.3]
        : kind === "move"
          ? [520, 760, 0.12, 0.32]
          : [220, 150, 0.18, 0.3];

    const oscillator = context.createOscillator();
    oscillator.type = kind === "error" ? "sawtooth" : "square";
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);

    // A band-pass filter shapes the raw wave into something voice-like.
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = kind === "error" ? 500 : 1100;
    filter.Q.value = 2.2;

    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);

    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(this.soundBus);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.02);
  }

  /** A short noisy thud when a blow lands in combat. */
  playHit(): void {
    const context = this.context;
    if (!context || !this.soundBus) return;
    const now = context.currentTime;
    const length = Math.floor(context.sampleRate * 0.09);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    const rng = new Rng(1234 + Math.floor(now * 1000) % 997);
    for (let i = 0; i < length; i++) data[i] = (rng.next() * 2 - 1) * Math.pow(1 - i / length, 2.2);
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.soundBus);
    noise.start(now);
  }

  /** The sound of a god power going off. */
  playPower(kind: string): void {
    const context = this.context;
    if (!context || !this.soundBus) return;
    const now = context.currentTime;
    if (kind === "bolt" || kind === "storm") {
      // A sharp electrical crack.
      const osc = context.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.25);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.soundBus);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (kind === "earthquake" || kind === "tornado") {
      // A low rumble.
      const osc = context.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(70, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 1.2);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
      osc.connect(gain);
      gain.connect(this.soundBus);
      osc.start(now);
      osc.stop(now + 1.35);
    } else if (kind === "heal" || kind === "plenty" || kind === "relic" || kind === "age-up") {
      this.twoTone(now, 520, 780, 0.09, 0.22);
      this.twoTone(now + 0.12, 660, 990, 0.09, 0.22);
    } else {
      // A dark drone for curse, pestilence, ceasefire, bronze, teleport.
      const osc = context.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.8);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(gain);
      gain.connect(this.soundBus);
      osc.start(now);
      osc.stop(now + 0.95);
    }
  }

  /** Two short tones in a row, used for chat messages. */
  private twoTone(now: number, first: number, second: number, gap: number, length: number): void {
    const context = this.context;
    if (!context || !this.soundBus) return;
    for (const [frequency, start] of [
      [first, now],
      [second, now + gap + length],
    ] as const) {
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      oscillator.connect(gain);
      gain.connect(this.soundBus);
      oscillator.start(start);
      oscillator.stop(start + length + 0.02);
    }
  }

  /** A short wooden click for buttons. */
  playClick(): void {
    const context = this.context;
    if (!context || !this.soundBus) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(660, now);
    oscillator.frequency.exponentialRampToValueAtTime(330, now + 0.07);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    oscillator.connect(gain);
    gain.connect(this.soundBus);
    oscillator.start(now);
    oscillator.stop(now + 0.1);
  }

  /** Looks ahead a little and books the notes that fall in that time. */
  private schedule = (): void => {
    const context = this.context;
    if (!context) return;
    const secondsPerBeat = 1 / BEATS_PER_SECOND[this.style];
    const phrases = PHRASES[this.style];

    while (this.nextNoteTime < context.currentTime + 0.6) {
      const phrase = phrases[PHRASE_ORDER[this.phrasePosition % PHRASE_ORDER.length]!]!;
      const [step, beats] = phrase[this.notePosition]!;
      if (step !== null) {
        const octave = this.style === "menu" && this.rng.next() < 0.12 ? 7 : 0;
        const frequency = KEYNOTE * 2 * semitoneRatio(MODE[(step + octave) % 7]! + 12 * Math.floor((step + octave) / 7));
        const loudness = 0.5 + this.rng.next() * 0.3;
        this.pluck(this.nextNoteTime, frequency, loudness);
        // Occasionally a second string sounds with the melody note, a fifth below.
        if (this.rng.next() < 0.3) this.pluck(this.nextNoteTime + 0.012, frequency / 1.5, loudness * 0.4);
      }
      // A low string marks the start of every other bar.
      if (this.notePosition === 0 && this.phrasePosition % 2 === 0) {
        this.pluck(this.nextNoteTime, KEYNOTE / 2, 0.5, true);
      }
      this.nextNoteTime += beats * secondsPerBeat;
      this.notePosition++;
      if (this.notePosition >= phrase.length) {
        this.notePosition = 0;
        this.phrasePosition++;
      }
    }
  };

  /** One plucked string: a quick attack and a long, slowly fading ring. */
  private pluck(time: number, frequency: number, loudness: number, bass = false): void {
    const context = this.context;
    if (!context || !this.musicBus) return;

    const body = context.createOscillator();
    body.type = "triangle";
    body.frequency.value = frequency;

    const brightness = context.createOscillator();
    brightness.type = "sine";
    brightness.frequency.value = frequency * 2;
    const brightnessGain = context.createGain();
    brightnessGain.gain.value = bass ? 0.08 : 0.3;

    const tone = context.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.setValueAtTime(bass ? 500 : 2600, time);
    tone.frequency.exponentialRampToValueAtTime(bass ? 180 : 900, time + 1.1);
    tone.Q.value = 1.2;

    const envelope = context.createGain();
    const peak = loudness * (bass ? 0.5 : 0.22);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(peak, time + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + (bass ? 2.8 : 2.2));

    body.connect(tone);
    brightness.connect(brightnessGain);
    brightnessGain.connect(tone);
    tone.connect(envelope);
    envelope.connect(this.musicBus);

    body.start(time);
    brightness.start(time);
    body.stop(time + 3);
    brightness.stop(time + 3);
  }

  /** A quiet held note underneath the melody that gives the music its warmth. */
  private restartDrone(): void {
    this.drone?.stop();
    const context = this.context;
    if (!context || !this.musicBus) return;

    const gain = context.createGain();
    gain.gain.value = 0.0001;
    fadeGain(gain.gain, this.style === "battle" ? 0.1 : 0.07, context.currentTime + 1.2, 2.5);
    const tone = context.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 420;
    tone.connect(gain);
    gain.connect(this.musicBus);

    const oscillators = [KEYNOTE / 2, KEYNOTE / 2 * 1.498].map((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = index === 0 ? "sawtooth" : "triangle";
      oscillator.frequency.value = frequency * (index === 0 ? 1 : 1.002);
      oscillator.detune.value = index * 4;
      oscillator.connect(tone);
      oscillator.start();
      return oscillator;
    });

    this.drone = {
      stop: () => {
        const now = context.currentTime;
        fadeGain(gain.gain, 0.0001, now, 0.8);
        for (const oscillator of oscillators) oscillator.stop(now + 1);
      },
    };
  }
}

function semitoneRatio(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

/** Moves a volume smoothly to a new value. */
function fadeGain(parameter: AudioParam, value: number, startTime: number, seconds: number): void {
  parameter.cancelScheduledValues(startTime);
  parameter.setValueAtTime(Math.max(parameter.value, 0.0001), startTime);
  parameter.exponentialRampToValueAtTime(Math.max(value, 0.0001), startTime + seconds);
}

/** Makes the fading noise that gives the echo its shape. */
function createEcho(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  const rng = new Rng(4242);
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const fade = Math.pow(1 - i / length, 2.6);
      samples[i] = (rng.next() * 2 - 1) * fade * 0.5;
    }
  }
  return buffer;
}
