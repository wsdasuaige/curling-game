// Generated sound: stone rumble, collisions, sweeping and a quiet rink pad.
// Everything is synthesized with WebAudio, so the game ships no audio files.

export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleGain = null;
    this.sweepGain = null;
    this.padNodes = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.startRumble();
    this.startSweep();
    return true;
  }

  noiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // Brown-ish noise: the low roar of granite on pebbled ice.
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  startRumble() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.value = 0;
    src.connect(filter).connect(this.rumbleGain).connect(this.master);
    src.start();
    this.rumbleFilter = filter;
  }

  startSweep() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    src.playbackRate.value = 1.7;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    filter.Q.value = 0.7;
    this.sweepGain = this.ctx.createGain();
    this.sweepGain.gain.value = 0;
    src.connect(filter).connect(this.sweepGain).connect(this.master);
    src.start();
  }

  // Called every frame with the delivered stone's speed and sweep amount
  // (0..1, ramping with the player's hold).
  update(speed, sweeping) {
    if (!this.ctx) return;
    const amount = sweeping === true ? 1 : Math.min(1, Math.max(0, sweeping || 0));
    const t = this.ctx.currentTime;
    const rumble = Math.min(0.34, speed / 900);
    this.rumbleGain.gain.setTargetAtTime(speed > 6 ? rumble : 0, t, 0.08);
    this.rumbleFilter.frequency.setTargetAtTime(300 + speed * 1.1, t, 0.1);
    this.sweepGain.gain.setTargetAtTime(amount > 0 && speed > 20 ? 0.13 * amount : 0, t, 0.05);
  }

  clack(strength) {
    if (!this.ctx || strength <= 0.02) return;
    const t = this.ctx.currentTime;
    // Granite knock: a bright tick over a low thump, plus ice-chip hiss.
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180 + strength * 700, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.07);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.5, 0.12 + strength * 0.45), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.12);

    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(210 + strength * 90, t);
    thump.frequency.exponentialRampToValueAtTime(95, t + 0.09);
    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(0.10 + strength * 0.30, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    thump.connect(thumpGain).connect(this.master);
    thump.start(t);
    thump.stop(t + 0.14);

    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer();
    hiss.playbackRate.value = 2.6;
    const hissFilter = this.ctx.createBiquadFilter();
    hissFilter.type = 'highpass';
    hissFilter.frequency.value = 3200;
    const hissGain = this.ctx.createGain();
    hissGain.gain.setValueAtTime(0.05 + strength * 0.16, t);
    hissGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    hiss.connect(hissFilter).connect(hissGain).connect(this.master);
    hiss.start(t);
    hiss.stop(t + 0.09);
  }

  release() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(196, t);
    osc.frequency.exponentialRampToValueAtTime(147, t + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  chime(points) {
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const count = Math.min(notes.length, 1 + points);
    for (let i = 0; i < count; i++) {
      const t = this.ctx.currentTime + i * 0.13;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = notes[i];
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.75);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }
}
