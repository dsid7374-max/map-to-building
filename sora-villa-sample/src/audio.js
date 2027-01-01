/**
 * Zero-asset procedural Web Audio engine:
 *  - Surface-aware footsteps (stone, wood, outdoor)
 *  - Drawer slide & door latch foley
 *  - Subtle coastal wind / water ambience
 *  - Soft pentatonic ambient pad + arpeggio music
 */
export class VillaAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.musicTimer = null;
    this.stepAccum = 0;
    this.ambientGain = null;
    this.noteIdx = 0;
  }

  toggle() {
    if (!this.ctx) {
      this._init();
    }
    this.enabled = !this.enabled;
    if (this.ctx.state === 'suspended' && this.enabled) {
      this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.enabled ? 0.55 : 0.0, now, 0.18);
    return this.enabled;
  }

  _init() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    // Coastal breeze / gentle water bed (looping pink-ish filtered noise)
    const bufLen = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2;
    }
    const amb = this.ctx.createBufferSource();
    amb.buffer = buf;
    amb.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 340;
    lp.Q.value = 0.6;
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.16;
    amb.connect(lp).connect(this.ambientGain).connect(this.master);
    amb.start();

    // Gentle algorithmic ambient chord pad / sparse arpeggio
    const scale = [220, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    const playChime = () => {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = scale[(this.noteIdx * 3 + (Math.random() > 0.5 ? 1 : 0)) % scale.length];
      this.noteIdx++;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const flt = this.ctx.createBiquadFilter();
      osc.type = 'sine';
      osc2.type = 'triangle';
      osc.frequency.value = freq;
      osc2.frequency.value = freq * 2.002;
      flt.type = 'lowpass';
      flt.frequency.value = 950;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.045, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
      osc.connect(flt);
      osc2.connect(flt);
      flt.connect(g).connect(this.master);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 3.5);
      osc2.stop(now + 3.5);
    };
    this.musicTimer = setInterval(playChime, 2400);
  }

  setOutdoorMix(amount) {
    if (!this.ambientGain || !this.ctx) return;
    this.ambientGain.gain.setTargetAtTime(0.11 + amount * 0.22, this.ctx.currentTime, 0.35);
  }

  updateWalk(distDelta, surface = 'stone') {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    this.stepAccum += distDelta;
    if (this.stepAccum >= 0.72) {
      this.stepAccum -= 0.72;
      this.playFootstep(surface);
    }
  }

  playFootstep(surface) {
    const now = this.ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;
    if (surface === 'wood') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.085);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.12);
    } else {
      const len = Math.floor(this.ctx.sampleRate * 0.06);
      const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = b;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = (surface === 'outdoor' ? 520 : 1250) * jitter;
      flt.Q.value = surface === 'outdoor' ? 0.9 : 2.2;
      const g = this.ctx.createGain();
      g.gain.value = surface === 'outdoor' ? 0.14 : 0.18;
      src.connect(flt).connect(g).connect(this.master);
      src.start(now);
    }
  }

  playCabinet(opening = true) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.24);
    const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * 0.4;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(opening ? 380 : 540, now);
    flt.frequency.exponentialRampToValueAtTime(opening ? 640 : 280, now + 0.22);
    flt.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.value = 0.24;
    src.connect(flt).connect(g).connect(this.master);
    src.start(now);
  }
}
