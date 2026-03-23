type SoundCategory = "sfx" | "music";

interface VolumeSettings {
  master: number;
  sfx: number;
  music: number;
  muted: boolean;
}

const STORAGE_KEY = "jp4p_sound_settings";

const GAME_SOUNDS: Record<string, { animal: string; ambient: string }> = {
  "under-the-sea": { animal: "/sounds/ocean-waves.mp3", ambient: "/sounds/under-the-sea-music.mp3" },
  "playful-puppies": { animal: "/sounds/puppy-barking.mp3", ambient: "/sounds/puppy-hassling.mp3" },
  "cool-cats": { animal: "/sounds/cat-meow.mp3", ambient: "/sounds/forest-ambience.mp3" },
  "chicken-coop": { animal: "/sounds/chicken-soundscape.mp3", ambient: "/sounds/forest-ambience.mp3" },
  "happy-cows": { animal: "/sounds/cow-moo.mp3", ambient: "/sounds/wind-ambient.mp3" },
  "wild-horses": { animal: "/sounds/horse-neigh.mp3", ambient: "/sounds/wind-ambient.mp3" },
  "lion-kingdom": { animal: "/sounds/lion-roar.mp3", ambient: "/sounds/insects-ambient.mp3" },
  "safari-adventure": { animal: "/sounds/elephant-trumpet.mp3", ambient: "/sounds/insects-ambient.mp3" },
  "snake-charmer": { animal: "/sounds/snake-hiss.mp3", ambient: "/sounds/insects-ambient.mp3" },
  "spider-web": { animal: "/sounds/insects-ambient.mp3", ambient: "/sounds/forest-ambience.mp3" },
  "panda-paradise": { animal: "/sounds/bear-growl.mp3", ambient: "/sounds/bird-singing.mp3" },
  "outback-adventure": { animal: "/sounds/bird-singing.mp3", ambient: "/sounds/wind-ambient.mp3" },
  "alaska-wild": { animal: "/sounds/wolf-howl.mp3", ambient: "/sounds/wind-ambient.mp3" },
  "savanna": { animal: "/sounds/lion-roar.mp3", ambient: "/sounds/insects-ambient.mp3" },
  "galapagos-islands": { animal: "/sounds/penguin-call.mp3", ambient: "/sounds/ocean-waves.mp3" },
  "hawaii-reef": { animal: "/sounds/tropical-birds.mp3", ambient: "/sounds/ocean-waves.mp3" },
  "antarctic-expedition": { animal: "/sounds/penguin-call.mp3", ambient: "/sounds/wind-ambient.mp3" },
};

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private settings: VolumeSettings;
  private initialized = false;
  private spinTimer: number | null = null;
  private currentGame: string | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGainNode: GainNode | null = null;
  private animalTimer: number | null = null;
  private ambientAudio: HTMLAudioElement | null = null;
  private lobbyAudio: HTMLAudioElement | null = null;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private audioCache: Map<string, AudioBuffer> = new Map();
  private loadingPromises: Map<string, Promise<AudioBuffer | null>> = new Map();

  constructor() {
    this.settings = this.loadSettings();
  }

  private loadSettings(): VolumeSettings {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // Never restore a muted state — always start unmuted
        return { ...parsed, muted: false };
      }
    } catch {}
    return { master: 0.5, sfx: 0.7, music: 0.3, muted: false };
  }

  private saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {}
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
      this.initialized = true;
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyVolumes() {
    if (!this.masterGain || !this.sfxGain || !this.musicGain) return;
    const m = this.settings.muted ? 0 : this.settings.master;
    this.masterGain.gain.setValueAtTime(m, this.ctx?.currentTime || 0);
    this.sfxGain.gain.setValueAtTime(this.settings.sfx, this.ctx?.currentTime || 0);
    this.musicGain.gain.setValueAtTime(this.settings.music, this.ctx?.currentTime || 0);
  }

  private out(cat: SoundCategory): GainNode {
    return cat === "music" ? this.musicGain! : this.sfxGain!;
  }

  private async loadAudio(url: string): Promise<AudioBuffer | null> {
    if (this.audioCache.has(url)) {
      return this.audioCache.get(url)!;
    }
    if (this.loadingPromises.has(url)) {
      return this.loadingPromises.get(url)!;
    }
    const promise = (async () => {
      try {
        const ctx = this.ensureContext();
        const response = await fetch(url);
        if (!response.ok) return null;
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
        this.audioCache.set(url, audioBuffer);
        return audioBuffer;
      } catch {
        return null;
      }
    })();
    this.loadingPromises.set(url, promise);
    const result = await promise;
    this.loadingPromises.delete(url);
    return result;
  }

  private playBuffer(buffer: AudioBuffer, dest: GainNode, volume = 1, loop = false): AudioBufferSourceNode {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    source.connect(gain);
    gain.connect(dest);
    source.start(0);
    this.activeSources.add(source);
    source.onended = () => { this.activeSources.delete(source); };
    return source;
  }

  private noiseBuf(dur: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  init() { this.ensureContext(); }
  get isMuted() { return this.settings.muted; }
  get masterVolume() { return this.settings.master; }
  get sfxVolume() { return this.settings.sfx; }
  get musicVolume() { return this.settings.music; }

  toggleMute(): boolean {
    this.settings.muted = !this.settings.muted;
    this.applyVolumes();
    this.saveSettings();
    if (this.settings.muted) {
      if (this.ambientAudio) this.ambientAudio.pause();
      if (this.lobbyAudio) this.lobbyAudio.pause();
      this.stopSpinSound();
    } else {
      if (this.ambientAudio && this.ambientAudio.paused) this.ambientAudio.play().catch(() => {});
      if (this.lobbyAudio && this.lobbyAudio.paused) this.lobbyAudio.play().catch(() => {});
    }
    return this.settings.muted;
  }

  setMasterVolume(v: number) { this.settings.master = Math.max(0, Math.min(1, v)); this.applyVolumes(); this.saveSettings(); }
  setSfxVolume(v: number) { this.settings.sfx = Math.max(0, Math.min(1, v)); this.applyVolumes(); this.saveSettings(); }
  setMusicVolume(v: number) { this.settings.music = Math.max(0, Math.min(1, v)); this.applyVolumes(); this.saveSettings(); }

  playButtonClick() {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(1200, t);
    o.frequency.exponentialRampToValueAtTime(800, t + 0.04);
    g.gain.setValueAtTime(0.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g);
    g.connect(this.out("sfx"));
    o.start(t);
    o.stop(t + 0.06);
  }

  startSpinSound() {
    if (this.settings.muted) return;
    this.ensureContext();
    this.stopSpinSound();
    const tick = () => {
      if (this.settings.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf(0.015);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 4000 + Math.random() * 2000;
      bp.Q.value = 5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.015);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.out("sfx"));
      src.start(t);
    };
    tick();
    this.spinTimer = window.setInterval(tick, 55);
  }

  stopSpinSound() {
    if (this.spinTimer !== null) { clearInterval(this.spinTimer); this.spinTimer = null; }
  }

  playReelStop(colIndex: number) {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf(0.15);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 400 + colIndex * 80;
    lp.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.out("sfx"));
    src.start(t);
  }

  playSmallWin() {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    const out = this.out("sfx");
    const t = ctx.currentTime;
    [523, 659, 784].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t + i * 0.12);
      g.gain.setValueAtTime(0, t + i * 0.12);
      g.gain.linearRampToValueAtTime(0.12, t + i * 0.12 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.25);
      o.connect(g);
      g.connect(out);
      o.start(t + i * 0.12);
      o.stop(t + i * 0.12 + 0.25);
    });

    if (this.currentGame) {
      this.playAnimalSound(0.4);
    }
  }

  playBigWin() {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    const out = this.out("sfx");
    const t = ctx.currentTime;
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t + i * 0.09);
      g.gain.setValueAtTime(0, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.12, t + i * 0.09 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.3);
      o.connect(g);
      g.connect(out);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.3);
    });

    if (this.currentGame) {
      this.playAnimalSound(0.6);
    }
  }

  playJackpotWin() {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    const out = this.out("sfx");
    const t = ctx.currentTime;
    [[262, 330, 392], [330, 415, 494], [392, 494, 587], [523, 659, 784]].forEach((chord, ci) => {
      chord.forEach((f) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(f, t + ci * 0.25);
        g.gain.setValueAtTime(0, t + ci * 0.25);
        g.gain.linearRampToValueAtTime(0.1, t + ci * 0.25 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + ci * 0.25 + 0.6);
        o.connect(g);
        g.connect(out);
        o.start(t + ci * 0.25);
        o.stop(t + ci * 0.25 + 0.6);
      });
    });

    if (this.currentGame) {
      this.playAnimalSound(0.8);
      setTimeout(() => this.playAnimalSound(0.8), 600);
    }
  }

  playCoinCascade() {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    const out = this.out("sfx");
    for (let i = 0; i < 10; i++) {
      const t = ctx.currentTime + i * 0.05 + Math.random() * 0.03;
      const f = 4000 + Math.random() * 4000;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.04);
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.06);
    }
  }

  playBonusTrigger() {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    const out = this.out("sfx");
    const t = ctx.currentTime;
    [784, 988, 1175, 1319, 1568].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t + i * 0.07);
      g.gain.setValueAtTime(0, t + i * 0.07);
      g.gain.linearRampToValueAtTime(0.12, t + i * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.3);
      o.connect(g);
      g.connect(out);
      o.start(t + i * 0.07);
      o.stop(t + i * 0.07 + 0.3);
    });

    if (this.currentGame) {
      this.playAnimalSound(0.7);
    }
  }

  private async playAnimalSound(volume = 0.5) {
    if (this.settings.muted || !this.currentGame) return;
    const sounds = GAME_SOUNDS[this.currentGame];
    if (!sounds) return;
    const buffer = await this.loadAudio(sounds.animal);
    if (!buffer || !this.ctx) return;
    this.playBuffer(buffer, this.out("sfx"), volume);
  }

  startLobbyAmbient() {
    if (this.settings.muted) return;
    if (!this.lobbyAudio) {
      this.lobbyAudio = new Audio("/sounds/casino-ambience.mp3");
      this.lobbyAudio.loop = true;
      this.lobbyAudio.volume = 0.35;
    }
    if (!this.lobbyAudio.paused) return;
    this.lobbyAudio.play().catch(() => {
      // autoplay blocked — will retry when unlockAudio() is called
    });
  }

  unlockAudio() {
    // Resume Web Audio context for game SFX
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (this.settings.muted) return;
    // Resume lobby music if it was blocked
    if (this.lobbyAudio && this.lobbyAudio.paused) {
      this.lobbyAudio.play().catch(() => {});
    }
    // Resume game ambient if it was blocked
    if (this.ambientAudio && this.ambientAudio.paused) {
      this.ambientAudio.play().catch(() => {});
    }
  }

  stopLobbyAmbient() {
    if (this.lobbyAudio) {
      this.lobbyAudio.pause();
      this.lobbyAudio.currentTime = 0;
      this.lobbyAudio = null;
    }
  }

  async startAmbient(gameSlug: string) {
    if (this.settings.muted) return;
    if (this.currentGame === gameSlug) return;
    this.stopLobbyAmbient();
    this.stopAmbient();
    this.currentGame = gameSlug;

    const sounds = GAME_SOUNDS[gameSlug];
    if (!sounds) return;

    // Background ambient — HTML5 Audio (reliable, no AudioContext needed)
    const audio = new Audio(sounds.ambient);
    audio.loop = true;
    audio.volume = 0.35;
    this.ambientAudio = audio;
    audio.play().catch(() => {
      // Autoplay blocked — retry on first user interaction
      const retry = () => {
        if (this.ambientAudio === audio && !this.settings.muted) {
          audio.play().catch(() => {});
        }
        document.removeEventListener("click", retry);
        document.removeEventListener("touchstart", retry);
      };
      document.addEventListener("click", retry, { once: true });
      document.addEventListener("touchstart", retry, { once: true });
    });

    // Animal SFX — scheduled via Web Audio API
    const animalBuffer = await this.loadAudio(sounds.animal);
    if (this.currentGame !== gameSlug || !animalBuffer) return;

    const scheduleAnimal = () => {
      if (this.currentGame !== gameSlug || this.settings.muted) return;
      if (this.ctx && animalBuffer) {
        this.ensureContext();
        this.playBuffer(animalBuffer, this.out("sfx"), 0.35);
      }
      const nextDelay = 6000 + Math.random() * 10000;
      this.animalTimer = window.setTimeout(scheduleAnimal, nextDelay);
    };
    this.animalTimer = window.setTimeout(scheduleAnimal, 3000 + Math.random() * 5000);
  }

  private playBufferToNode(buffer: AudioBuffer, dest: AudioNode, loop = false): AudioBufferSourceNode {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.connect(dest);
    source.start(0);
    return source;
  }

  stopAmbient() {
    this.currentGame = null;
    if (this.ambientAudio) {
      this.ambientAudio.pause();
      this.ambientAudio.src = "";
      this.ambientAudio = null;
    }
    if (this.ambientSource) {
      try { this.ambientSource.stop(); } catch {}
      this.ambientSource = null;
    }
    if (this.ambientGainNode) {
      try { this.ambientGainNode.disconnect(); } catch {}
      this.ambientGainNode = null;
    }
    if (this.animalTimer !== null) {
      clearTimeout(this.animalTimer);
      this.animalTimer = null;
    }
    this.activeSources.forEach((src) => { try { src.stop(); } catch {} });
    this.activeSources.clear();
  }

  getThemeForGame(slug: string): string | undefined {
    return slug;
  }

  cleanup() {
    this.stopSpinSound();
    this.stopAmbient();
    this.stopLobbyAmbient();
    if (this.ctx && this.ctx.state !== "closed") this.ctx.close();
    this.ctx = null;
    this.initialized = false;
  }
}

export const soundManager = new SoundManager();
