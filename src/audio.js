// Ember Run audio: synthesized with Web Audio, so there are no sound files to load.
// Bus layout:  Master <- MusicDuck <- Music,  Master <- SFX
// Sliders are 0..1 and squared before use, so the change is spread over the whole slider.
(function (root) {
  const Audio = {
    ctx: null,
    buses: null,
    settings: { music: 0.6, sfx: 0.8 },
    song: null,
    timer: null,

    // Browsers allow sound only after a click or key press; call this from one.
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      const master = ctx.createGain();
      const comp = ctx.createDynamicsCompressor(); // keeps stacked blips from clipping
      comp.threshold.value = -12; comp.ratio.value = 4;
      master.gain.value = 0.9;
      master.connect(comp).connect(ctx.destination);
      const duck = ctx.createGain(); duck.connect(master);
      const music = ctx.createGain(); music.connect(duck);
      const sfx = ctx.createGain(); sfx.connect(master);
      this.buses = { master, duck, music, sfx };
      this.apply();
      if (this.song) this.play(this.song);
    },

    setVolumes(settings) {
      this.settings = { ...this.settings, ...settings };
      this.apply();
    },

    apply() {
      if (!this.buses) return;
      const t = this.ctx.currentTime;
      this.buses.music.gain.setTargetAtTime(this.settings.music ** 2 * 0.5, t, 0.05);
      this.buses.sfx.gain.setTargetAtTime(this.settings.sfx ** 2, t, 0.05);
    },

    // Dip the music under a big moment, then let it back up (a duck bus, so the
    // player's Music slider is never overwritten).
    duckMusic(depth = 0.25, hold = 0.5) {
      if (!this.buses) return;
      const g = this.buses.duck.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(depth, t, 0.03);
      g.setTargetAtTime(1, t + hold, 0.25);
    },

    tone(freq, { dur = 0.1, type = 'square', vol = 0.3, slide = 0, at = 0, bus = 'sfx', attack = 0.005 } = {}) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + at;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.buses[bus]);
      o.start(t);
      o.stop(t + dur + 0.05);
    },

    noise(dur = 0.2, vol = 0.3, cutoff = 1200) {
      if (!this.ctx) return;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      const f = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
      src.connect(f).connect(g).connect(this.buses.sfx);
      src.start();
    },

    // Small pitch variation so repeated sounds don't machine-gun.
    vary(f) { return f * (0.95 + Math.random() * 0.1); },

    sfx(name) {
      if (!this.ctx) return;
      const v = (f) => this.vary(f);
      switch (name) {
        case 'jump': this.tone(v(330), { dur: 0.12, vol: 0.18, slide: 300 }); break;
        case 'land': this.tone(v(120), { dur: 0.08, type: 'triangle', vol: 0.3, slide: -50 }); break;
        case 'coin': this.tone(v(880), { dur: 0.07, vol: 0.14 }); this.tone(v(1320), { dur: 0.1, vol: 0.12, at: 0.055 }); break;
        case 'spring': this.tone(220, { dur: 0.25, type: 'triangle', vol: 0.3, slide: 700 }); break;
        case 'stomp': this.noise(0.12, 0.35, 900); this.tone(v(180), { dur: 0.12, type: 'square', vol: 0.18, slide: -80 }); break;
        case 'check': [523, 659, 784].forEach((f, i) => this.tone(f, { dur: 0.12, type: 'triangle', vol: 0.22, at: i * 0.07 })); break;
        case 'star': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, { dur: 0.18, type: 'triangle', vol: 0.22, at: i * 0.06 })); break;
        case 'die': this.noise(0.35, 0.4, 600); this.tone(220, { dur: 0.4, type: 'sawtooth', vol: 0.2, slide: -170 }); this.duckMusic(0.2, 0.6); break;
        case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, { dur: 0.2, type: 'triangle', vol: 0.24, at: i * 0.1 })); this.duckMusic(0.3, 1.2); break;
        case 'ui-move': this.tone(660, { dur: 0.04, vol: 0.08 }); break;
        case 'ui-ok': this.tone(880, { dur: 0.06, vol: 0.1 }); this.tone(1320, { dur: 0.08, vol: 0.08, at: 0.05 }); break;
        case 'ui-back': this.tone(440, { dur: 0.07, vol: 0.09, slide: -120 }); break;
        default: break;
      }
    },

    // ---------- music: a short procedural loop per level ----------
    // song: { bpm, root (Hz), scale (semitones), bass (scale steps per beat), arp (steps per 8th) }
    play(song) {
      this.song = song;
      this.stop(false);
      if (!this.ctx || !song) return;
      const spb = 60 / song.bpm;
      let step = 0;
      let next = this.ctx.currentTime + 0.1;
      const note = (deg, oct = 0) => {
        const n = song.scale.length;
        const o = Math.floor(deg / n) + oct;
        const semi = song.scale[((deg % n) + n) % n] + 12 * o;
        return song.root * Math.pow(2, semi / 12);
      };
      // Lookahead scheduler: queue notes slightly ahead so timer jitter never shows.
      this.timer = setInterval(() => {
        while (next < this.ctx.currentTime + 0.25) {
          const at = next - this.ctx.currentTime;
          const beat = Math.floor(step / 2);
          if (step % 2 === 0) {
            const b = song.bass[beat % song.bass.length];
            if (b !== null) this.tone(note(b, -1), { dur: spb * 0.9, type: 'triangle', vol: 0.32, at, bus: 'music', attack: 0.01 });
            if (beat % 4 === 0) this.tone(55, { dur: 0.12, type: 'sine', vol: 0.45, slide: -25, at, bus: 'music' }); // soft kick
          }
          const a = song.arp[step % song.arp.length];
          if (a !== null) this.tone(note(a, 1), { dur: spb * 0.45, type: 'square', vol: 0.06, at, bus: 'music' });
          step += 1;
          next += spb / 2;
        }
      }, 60);
    },

    stop(clear = true) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      if (clear) this.song = null;
    },
  };

  root.GameAudio = Audio;
})(typeof window !== 'undefined' ? window : globalThis);
