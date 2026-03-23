/**
 * savannaSounds.ts
 * Serengeti soundtrack for the Savanna slot game.
 *
 * Real recordings used:
 *  - savanna-conga.mp3  — African conga drum loop (main rhythmic bed)
 *  - savanna-lion.mp3   — Lion roar (big wins, wild bonus trigger)
 *  - savanna-elephant.mp3 — Elephant trumpet (bonus events)
 *
 * Synthesized layers (Web Audio API):
 *  - Sub-bass earth drone (37 Hz + warm bass)
 *  - Wind texture
 *  - D minor pentatonic melody (replaces kalimba until file is available)
 *  - Djembe-style reel-stop thuds
 */

// D minor pentatonic scale frequencies
const PENTA: number[] = [
  146.83, // D3
  174.61, // F3
  196.00, // G3
  220.00, // A3
  261.63, // C4
  293.66, // D4
  349.23, // F4
  392.00, // G4
  440.00, // A4
  523.25, // C5
];

class SavannaSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Ambient layer nodes (kept for cleanup)
  private droneNodes: AudioNode[] = [];
  private congatSource: AudioBufferSourceNode | null = null;
  private congaGain: GainNode | null = null;
  private kalimbaSource: AudioBufferSourceNode | null = null;
  private kalimbaGain: GainNode | null = null;

  private isRunning = false;
  private audioCache = new Map<string, AudioBuffer>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();

  // ── Context ────────────────────────────────────────────────
  private ensureCtx(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.7, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private get out(): AudioNode {
    return this.masterGain ?? this.ctx!.destination;
  }

  // ── Audio file loader with caching ─────────────────────────
  private async loadAudio(url: string): Promise<AudioBuffer | null> {
    if (this.audioCache.has(url)) return this.audioCache.get(url)!;
    if (this.loadingPromises.has(url)) return this.loadingPromises.get(url)!;
    const p = (async () => {
      try {
        const ctx = this.ensureCtx();
        const res = await fetch(url);
        if (!res.ok) return null;
        const ab = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(ab);
        this.audioCache.set(url, buf);
        return buf;
      } catch { return null; }
    })();
    this.loadingPromises.set(url, p);
    const result = await p;
    this.loadingPromises.delete(url);
    return result;
  }

  // ── Noise buffer helper ─────────────────────────────────────
  private makeNoise(dur: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ── Play a loaded buffer once ───────────────────────────────
  private playBuf(buf: AudioBuffer, volume = 1): AudioBufferSourceNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, ctx.currentTime);
    src.connect(g);
    g.connect(this.out);
    src.start();
    return src;
  }

  // ── Djembe drum hit (synthesized, for reel stops) ──────────
  private djembe(time: number, freq = 160, vol = 0.5, dur = 0.25) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq * 1.8, time);
    o.frequency.exponentialRampToValueAtTime(freq, time + 0.05);
    og.gain.setValueAtTime(vol * 0.75, time);
    og.gain.exponentialRampToValueAtTime(0.001, time + dur);
    o.connect(og); og.connect(this.out);
    o.start(time); o.stop(time + dur + 0.05);

    const ns = ctx.createBufferSource();
    ns.buffer = this.makeNoise(0.06);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.4, time);
    ng.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
    ns.connect(bp); bp.connect(ng); ng.connect(this.out);
    ns.start(time);
  }

  // ── Bass drum thud ──────────────────────────────────────────
  private bassDrum(time: number, vol = 0.5) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(75, time);
    o.frequency.exponentialRampToValueAtTime(38, time + 0.2);
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.38);
    o.connect(g); g.connect(this.out);
    o.start(time); o.stop(time + 0.4);
  }

  // ── Warm pad note (melody) ──────────────────────────────────
  private pad(freq: number, start: number, dur: number, vol = 0.07) {
    const ctx = this.ctx!;
    for (let h = 1; h <= 3; h++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = h === 1 ? "sine" : "triangle";
      o.frequency.setValueAtTime(freq * h, start);
      o.detune.setValueAtTime((Math.random() - 0.5) * 10, start);
      const amp = vol / h;
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(amp, start + 0.35);
      g.gain.setValueAtTime(amp, start + dur - 0.4);
      g.gain.linearRampToValueAtTime(0, start + dur);
      o.connect(g); g.connect(this.out);
      o.start(start); o.stop(start + dur + 0.1);
    }
  }

  // ── Sub-bass earth drone ────────────────────────────────────
  private startDrone() {
    const ctx = this.ensureCtx();
    const t = ctx.currentTime;

    // 37 Hz sub drone with beating
    [37, 37.5].forEach(f => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.11, t + 3);
      o.connect(g); g.connect(this.out);
      o.start(t);
      this.droneNodes.push(o, g);
    });

    // 110 Hz warm bass tone
    const bass = ctx.createOscillator();
    const bassG = ctx.createGain();
    bass.type = "triangle"; bass.frequency.setValueAtTime(110, t);
    bassG.gain.setValueAtTime(0, t);
    bassG.gain.linearRampToValueAtTime(0.065, t + 3.5);
    bass.connect(bassG); bassG.connect(this.out);
    bass.start(t);
    this.droneNodes.push(bass, bassG);

    // Low-pass filtered wind noise
    const noiseLen = Math.ceil(ctx.sampleRate * 30);
    const nBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const nd = nBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) nd[i] = Math.random() * 2 - 1;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf; nSrc.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 350;
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0, t);
    wg.gain.linearRampToValueAtTime(0.032, t + 2.5);
    nSrc.connect(lp); lp.connect(wg); wg.connect(this.out);
    nSrc.start(t);
    this.droneNodes.push(nSrc, lp, wg);
  }

  // ── Conga loop (real recording) ─────────────────────────────
  private async startConga() {
    const buf = await this.loadAudio("/sounds/savanna-conga.mp3");
    if (!buf || !this.ctx || !this.isRunning) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    this.congaGain = ctx.createGain();
    this.congaGain.gain.setValueAtTime(0, t);
    this.congaGain.gain.linearRampToValueAtTime(0.6, t + 2);
    this.congaGain.connect(this.out);

    this.congatSource = ctx.createBufferSource();
    this.congatSource.buffer = buf;
    this.congatSource.loop = true;
    this.congatSource.connect(this.congaGain);
    this.congatSource.start(t + 2);
  }

  // ── Kalimba loop (real recording) ───────────────────────────
  private async startKalimba() {
    const buf = await this.loadAudio("/sounds/savanna-kalimba.mp3");
    if (!buf || !this.ctx || !this.isRunning) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    this.kalimbaGain = ctx.createGain();
    this.kalimbaGain.gain.setValueAtTime(0, t);
    // Fades in after conga is established — gives layered feel
    this.kalimbaGain.gain.linearRampToValueAtTime(0.50, t + 5);
    this.kalimbaGain.connect(this.out);

    this.kalimbaSource = ctx.createBufferSource();
    this.kalimbaSource.buffer = buf;
    this.kalimbaSource.loop = true;
    this.kalimbaSource.connect(this.kalimbaGain);
    this.kalimbaSource.start(t + 4); // starts 4s in so conga leads
  }

  // ══════════════════════════════════════════════════════════════
  // Public API
  // ══════════════════════════════════════════════════════════════

  /** Start the full Serengeti score */
  start() {
    if (this.isRunning) return;
    this.ensureCtx();
    this.isRunning = true;

    this.startDrone();
    this.startConga();
    this.startKalimba();

    // Preload lion & elephant so they fire instantly
    this.loadAudio("/sounds/savanna-lion.mp3").catch(() => {});
    this.loadAudio("/sounds/savanna-elephant.mp3").catch(() => {});
  }

  /** Stop everything */
  stop() {
    this.isRunning = false;

    // Stop conga
    try { this.congatSource?.stop(); } catch {}
    try { this.congaGain?.disconnect(); } catch {}
    this.congatSource = null;
    this.congaGain = null;

    // Stop kalimba
    try { this.kalimbaSource?.stop(); } catch {}
    try { this.kalimbaGain?.disconnect(); } catch {}
    this.kalimbaSource = null;
    this.kalimbaGain = null;

    // Stop drone
    for (const node of this.droneNodes) {
      try {
        if (node instanceof AudioBufferSourceNode || node instanceof OscillatorNode) node.stop();
      } catch {}
      try { node.disconnect(); } catch {}
    }
    this.droneNodes = [];
  }

  // ── Game event sounds ───────────────────────────────────────

  /** Spin start — quick djembe accent */
  startSpin() {
    if (!this.isRunning || !this.ctx) return;
    this.djembe(this.ctx.currentTime, 175, 0.38, 0.22);
  }

  /** Reel stop — djembe thud, pitch varies by column */
  reelStop(col: number) {
    if (!this.isRunning || !this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = [125, 145, 160, 175, 138];
    this.djembe(t, freqs[col] ?? 150, 0.52, 0.30);
    this.bassDrum(t, 0.20);
  }

  /** Small win — 3-note pentatonic chime */
  smallWin() {
    if (!this.isRunning || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [PENTA[4], PENTA[6], PENTA[8]].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(f, t + i * 0.13);
      g.gain.setValueAtTime(0, t + i * 0.13);
      g.gain.linearRampToValueAtTime(0.15, t + i * 0.13 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.13 + 0.4);
      o.connect(g); g.connect(this.out);
      o.start(t + i * 0.13); o.stop(t + i * 0.13 + 0.45);
    });
    // Short conga accent
    [0.35, 0.42, 0.49].forEach(d => this.djembe(t + d, 220, 0.20, 0.12));
  }

  /** Big win — fanfare + real lion roar */
  async bigWin() {
    if (!this.isRunning || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Ascending pentatonic run
    [PENTA[0], PENTA[2], PENTA[4], PENTA[5], PENTA[7], PENTA[9]].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(f, t + i * 0.1);
      g.gain.setValueAtTime(0, t + i * 0.1);
      g.gain.linearRampToValueAtTime(0.16, t + i * 0.1 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.1 + 0.5);
      o.connect(g); g.connect(this.out);
      o.start(t + i * 0.1); o.stop(t + i * 0.1 + 0.55);
    });
    // Drum rolls
    [0, 0.08, 0.16, 0.55, 0.63].forEach(d => this.djembe(t + d, 195, 0.45, 0.18));
    [0, 0.55].forEach(d => this.bassDrum(t + d, 0.55));

    // Real lion roar after the musical fanfare
    const buf = await this.loadAudio("/sounds/savanna-lion.mp3");
    if (buf && this.ctx) this.playBuf(buf, 0.8);
  }

  /** Bonus trigger — drum crescendo + elephant call */
  async bonusTrigger() {
    if (!this.isRunning || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Accelerating drum crescendo
    [0, 0.14, 0.26, 0.37, 0.46, 0.54, 0.61, 0.67].forEach((d, i) => {
      this.djembe(t + d, 155 + i * 14, Math.min(0.28 + i * 0.07, 0.68), 0.22);
      if (i % 2 === 0) this.bassDrum(t + d, Math.min(0.28 + i * 0.05, 0.58));
    });

    // Pentatonic chord stab
    [PENTA[0], PENTA[2], PENTA[5]].forEach(f => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(f, t + 0.75);
      g.gain.setValueAtTime(0, t + 0.75);
      g.gain.linearRampToValueAtTime(0.14, t + 0.77);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
      o.connect(g); g.connect(this.out);
      o.start(t + 0.75); o.stop(t + 1.7);
    });

    // Real elephant call
    const buf = await this.loadAudio("/sounds/savanna-elephant.mp3");
    if (buf && this.ctx) setTimeout(() => this.playBuf(buf!, 0.7), 850);
  }

  /** Button tap — soft djembe knock */
  buttonClick() {
    if (!this.isRunning || !this.ctx) return;
    this.djembe(this.ctx.currentTime, 280, 0.18, 0.10);
  }

  /** Toggle mute — returns new muted state */
  setMuted(muted: boolean) {
    if (!this.masterGain || !this.ctx) return;
    const target = muted ? 0 : 0.7;
    this.masterGain.gain.linearRampToValueAtTime(target, this.ctx.currentTime + 0.3);
  }
}

export const savannaSounds = new SavannaSoundEngine();
