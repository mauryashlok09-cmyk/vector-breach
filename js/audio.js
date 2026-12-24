/* VECTOR BREACH — Polyphonic Web Audio synthesizer & synthwave sequencer */
(function (VB) {
  "use strict";

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxBus = null;
      this.musicBus = null;
      this.musicFilter = null;
      this.delaySend = null;
      this.noiseBuf = null;
      this.muted = false;
      this.musicMuted = false;
      this.bossMode = false;
      this.lastPlayed = {};
      this.pickupIdx = 0;
      this.lastPickup = 0;

      // Sequencer state (116 BPM)
      this.bpm = 116;
      this.stepTime = 60 / this.bpm / 2; // 8th note
      this.seqTimer = null;
      this.nextStepTime = 0;
      this.stepIndex = 0;
      this.playingMusic = false;
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();

        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;
        comp.connect(this.ctx.destination);

        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.master.connect(comp);

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.85;
        this.sfxBus.connect(this.master);

        // Subtle stereo-feel delay bus for chimes & level-up sparkles
        const delay = this.ctx.createDelay(0.5);
        delay.delayTime.value = 0.19;
        const fb = this.ctx.createGain();
        fb.gain.value = 0.34;
        const wet = this.ctx.createGain();
        wet.gain.value = 0.24;
        const dFilter = this.ctx.createBiquadFilter();
        dFilter.type = "lowpass";
        dFilter.frequency.value = 2600;
        delay.connect(dFilter);
        dFilter.connect(fb);
        fb.connect(delay);
        dFilter.connect(wet);
        wet.connect(this.master);
        this.delaySend = delay;

        this.musicFilter = this.ctx.createBiquadFilter();
        this.musicFilter.type = "lowpass";
        this.musicFilter.frequency.value = 1450;
        this.musicFilter.Q.value = 1.6;
        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = this.musicMuted ? 0 : 0.30;
        this.musicBus.connect(this.musicFilter);
        this.musicFilter.connect(this.master);

        // Shared 1s white noise buffer
        const len = Math.floor(this.ctx.sampleRate * 0.9);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }

      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.startMusic();
    }

    setBossMode(active) {
      this.bossMode = active;
      if (this.ctx && this.musicFilter) {
        const now = this.ctx.currentTime;
        this.musicFilter.frequency.cancelScheduledValues(now);
        this.musicFilter.frequency.setTargetAtTime(active ? 2600 : 1450, now, 0.4);
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
      }
      return this.muted;
    }

    toggleMusic() {
      this.musicMuted = !this.musicMuted;
      if (this.musicBus && this.ctx) {
        this.musicBus.gain.setTargetAtTime(this.musicMuted ? 0 : 0.30, this.ctx.currentTime, 0.05);
      }
      return this.musicMuted;
    }

    startMusic() {
      if (!this.ctx || this.playingMusic) return;
      this.playingMusic = true;
      this.nextStepTime = this.ctx.currentTime + 0.06;
      const tick = () => {
        if (!this.ctx) return;
        while (this.nextStepTime < this.ctx.currentTime + 0.14) {
          this._scheduleStep(this.stepIndex, this.nextStepTime);
          this.nextStepTime += this.stepTime;
          this.stepIndex = (this.stepIndex + 1) % 32; // 4 bars of 8th notes
        }
      };
      this.seqTimer = window.setInterval(tick, 35);
    }

    _scheduleStep(step, t) {
      if (!this.ctx || this.musicMuted || this.muted) return;
      const bar = Math.floor(step / 8); // 0..3
      const beat8 = step % 8;
      // Progression: Am -> F -> C -> G (shift darker slightly during boss)
      const bassRoots = this.bossMode ? [55.0, 46.25, 43.65, 49.0] : [55.0, 43.65, 65.41, 49.0];
      const chords = this.bossMode
        ? [[220, 261.63, 329.63], [185, 233.08, 277.18], [174.61, 220, 261.63], [196, 246.94, 311.13]]
        : [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 261.63, 329.63], [196, 246.94, 293.66]];
      const arpOrder = [0, 1, 2, 1, 2, 0, 1, 2];

      // Warm sawtooth 8th-note synthwave bass
      const root = bassRoots[bar] * (beat8 === 3 || beat8 === 7 ? 2 : 1);
      const bOsc = this.ctx.createOscillator();
      const bOsc2 = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bOsc.type = "sawtooth";
      bOsc2.type = "triangle";
      bOsc.frequency.setValueAtTime(root, t);
      bOsc2.frequency.setValueAtTime(root * 1.006, t);
      bGain.gain.setValueAtTime(0.001, t);
      bGain.gain.exponentialRampToValueAtTime(0.24, t + 0.01);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + this.stepTime * 0.92);
      bOsc.connect(bGain);
      bOsc2.connect(bGain);
      bGain.connect(this.musicBus);
      bOsc.start(t);
      bOsc2.start(t);
      bOsc.stop(t + this.stepTime);
      bOsc2.stop(t + this.stepTime);

      // Glassy arp pluck
      const chord = chords[bar];
      const af = chord[arpOrder[beat8]] * (this.bossMode && beat8 % 2 === 1 ? 2 : 1);
      const aOsc = this.ctx.createOscillator();
      const aGain = this.ctx.createGain();
      aOsc.type = "triangle";
      aOsc.frequency.setValueAtTime(af, t);
      aGain.gain.setValueAtTime(0.001, t);
      aGain.gain.exponentialRampToValueAtTime(0.085, t + 0.008);
      aGain.gain.exponentialRampToValueAtTime(0.001, t + this.stepTime * 0.85);
      aOsc.connect(aGain);
      aGain.connect(this.musicBus);
      aOsc.start(t);
      aOsc.stop(t + this.stepTime);

      // Soft sustained pad on bar start
      if (beat8 === 0) {
        const dur = this.stepTime * 8;
        for (const f of chord) {
          const p = this.ctx.createOscillator();
          const pg = this.ctx.createGain();
          p.type = "sine";
          p.frequency.setValueAtTime(f * 0.5, t);
          pg.gain.setValueAtTime(0.001, t);
          pg.gain.linearRampToValueAtTime(0.055, t + 0.5);
          pg.gain.linearRampToValueAtTime(0.001, t + dur);
          p.connect(pg);
          pg.connect(this.musicBus);
          p.start(t);
          p.stop(t + dur + 0.05);
        }
      }

      // Kick on 0 & 4 (plus driving syncopation on 3 in boss mode), snare on 2 & 6, hat shimmer on off-beats
      if (beat8 === 0 || beat8 === 4 || (this.bossMode && beat8 === 3)) {
        const k = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        k.type = "sine";
        k.frequency.setValueAtTime(125, t);
        k.frequency.exponentialRampToValueAtTime(38, t + 0.14);
        kg.gain.setValueAtTime(0.42, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        k.connect(kg);
        kg.connect(this.musicBus);
        k.start(t);
        k.stop(t + 0.2);
      } else if (beat8 === 2 || beat8 === 6) {
        this._noiseBurst(t, 0.08, 1900, "highpass", 0.095, this.musicBus);
      } else if (beat8 % 2 === 1) {
        this._noiseBurst(t, 0.03, 6200, "highpass", 0.04, this.musicBus);
      }
    }

    _noiseBurst(t, dur, freq, filterType, gainVal, dest) {
      if (!this.noiseBuf) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainVal, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    _tone(t, dur, f0, f1, type, gainVal, dest, sendDelay = false) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f0), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(gainVal, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(dest);
      if (sendDelay && this.delaySend) g.connect(this.delaySend);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    play(name, combo = 1, minGap = 0.03) {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const t = this.ctx.currentTime;
      const last = this.lastPlayed[name] ?? -10;
      if (t - last < minGap) return;
      this.lastPlayed[name] = t;

      const d = this.sfxBus;
      switch (name) {
        case "shoot": {
          const jitter = VB.rand(0.94, 1.08);
          this._tone(t, 0.075, 860 * jitter, 210, "triangle", 0.16, d);
          this._noiseBurst(t, 0.03, 2400, "bandpass", 0.05, d);
          break;
        }
        case "crit_shoot": {
          this._tone(t, 0.11, 1340, 260, "sawtooth", 0.13, d);
          this._tone(t, 0.09, 640, 190, "sine", 0.16, d);
          break;
        }
        case "hit": {
          this._tone(t, 0.045, VB.rand(460, 620), 170, "triangle", 0.11, d);
          break;
        }
        case "kill": {
          const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
          const f = notes[Math.min(notes.length - 1, Math.floor((combo - 1) / 2))];
          this._tone(t, 0.14, f, f * 0.34, "sawtooth", 0.14, d);
          this._noiseBurst(t, 0.11, 1200, "bandpass", 0.16, d);
          break;
        }
        case "explosion": {
          this._tone(t, 0.36, 165, 32, "sine", 0.38, d);
          this._noiseBurst(t, 0.34, 900, "lowpass", 0.28, d);
          break;
        }
        case "boss_kill": {
          this._tone(t, 0.95, 190, 28, "sawtooth", 0.28, d);
          this._tone(t, 0.90, 96, 24, "sine", 0.44, d);
          this._noiseBurst(t, 0.85, 1100, "lowpass", 0.32, d);
          this._tone(t + 0.1, 0.65, 440, 880, "triangle", 0.16, d, true);
          break;
        }
        case "dash": {
          this._tone(t, 0.15, 290, 940, "triangle", 0.18, d);
          this._noiseBurst(t, 0.17, 1400, "bandpass", 0.18, d);
          break;
        }
        case "emp": {
          this._tone(t, 0.56, 440, 40, "sine", 0.42, d);
          this._tone(t, 0.42, 200, 1140, "triangle", 0.18, d, true);
          this._noiseBurst(t, 0.38, 1200, "bandpass", 0.24, d);
          break;
        }
        case "pickup": {
          const pent = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
          if (t - this.lastPickup > 0.65) this.pickupIdx = 0;
          else this.pickupIdx = Math.min(pent.length - 1, this.pickupIdx + 1);
          this.lastPickup = t;
          const f = pent[this.pickupIdx];
          this._tone(t, 0.095, f, f * 1.12, "sine", 0.14, d, true);
          break;
        }
        case "heal": {
          this._tone(t, 0.18, 440, 659.25, "sine", 0.20, d, true);
          this._tone(t + 0.07, 0.22, 659.25, 880, "triangle", 0.16, d, true);
          break;
        }
        case "level_up": {
          const notes = [440, 554.37, 659.25, 880, 1108.73];
          notes.forEach((f, i) => {
            this._tone(t + i * 0.065, 0.36, f, f * 1.01, "triangle", 0.15, d, true);
          });
          break;
        }
        case "select": {
          this._tone(t, 0.09, 620, 930, "sine", 0.18, d, true);
          this._tone(t + 0.04, 0.13, 930, 1240, "triangle", 0.14, d, true);
          break;
        }
        case "player_hit": {
          this._tone(t, 0.28, 220, 52, "square", 0.24, d);
          this._noiseBurst(t, 0.24, 700, "lowpass", 0.3, d);
          break;
        }
        case "shield_break": {
          this._tone(t, 0.24, 980, 240, "triangle", 0.22, d, true);
          this._tone(t, 0.18, 1520, 440, "sine", 0.16, d);
          break;
        }
        case "wave": {
          [329.63, 493.88, 659.25].forEach((f, i) => {
            this._tone(t + i * 0.07, 0.42, f, f, "triangle", 0.14, d, true);
          });
          break;
        }
        case "boss_warn": {
          this._tone(t, 0.55, 110, 146.8, "sawtooth", 0.22, d);
          this._tone(t, 0.55, 220, 293.6, "triangle", 0.15, d, true);
          this._tone(t + 0.38, 0.48, 110, 146.8, "sawtooth", 0.20, d);
          break;
        }
        case "enemy_shoot": {
          this._tone(t, 0.08, 360, 155, "square", 0.065, d);
          break;
        }
      }
    }
  }

  VB.AudioEngine = AudioEngine;
})(window.VB);
