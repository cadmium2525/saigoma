/*
 * 賽独楽：音。曲と効果音は作曲アプリ「かなでる」のエンジンで作り、MP3 に書き出したもの（audio-src/ に元データ）。
 * 曲の MP3 は前後に 0.25 秒ずつ余分があり、loopStart 〜 loopEnd を継ぎ目なくくり返す。
 */
const LOOPS = { title: 49.65517, battle: 49.23077, boss: 44.65116, rest: 41.73913 };
const VOL = { hit1: 0.5, hit2: 0.5, heavy: 0.8, wall: 0.75, dash: 0.4, edash: 0.45, warn: 0.28, launch: 0.5, wind: 0.35, count: 0.7, go: 0.8, full: 0.55, reel: 0.3, stop: 0.75, blade: 0.35, boom: 0.6, slam: 0.85, shot: 0.35, low: 0.8, cur: 0.4, ok: 0.5, back: 0.45, miss: 0.5, stun: 0.5, ko: 0.9, oni: 0.65 };
const SFX = ['hit1', 'hit2', 'heavy', 'wall', 'dash', 'edash', 'warn', 'launch', 'wind', 'count', 'go', 'full', 'reel', 'stop', 's1', 's2', 's3', 's4', 's5', 's6', 'blade', 'boom', 'slam', 'shot', 'guard', 'heal', 'role', 'rolebig', 'miss', 'stun', 'ko', 'fall', 'low', 'revive', 'oni', 'ok', 'cur', 'back', 'forge', 'clear', 'win', 'lose'];

/* iPhone のマナーモード（消音）では鳴らさない。Safari の自動判定だと消音でも鳴ることがあるので「環境音」と明示する（他のアプリの音楽も止めない） */
const quiet = () => { try { const s = navigator.audioSession; if (s && s.type !== 'ambient') s.type = 'ambient'; } catch {} };

export class Audio2 {
  constructor() { this.buf = {}; this.last = {}; this.want = null; this.bgmOn = true; this.seOn = true; quiet(); }
  /** 最初のタップで呼ぶ（スマホは操作の中でしか音を出せない） */
  unlock() {
    quiet(); if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.out = c.createDynamicsCompressor(); this.out.threshold.value = -10; this.out.connect(c.destination);
    this.se = c.createGain(); this.se.gain.value = this.seOn ? 1 : 0; this.se.connect(this.out);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.mg = c.createGain(); this.mg.gain.value = this.bgmOn ? 0.5 : 0; this.lp.connect(this.mg); this.mg.connect(this.out);
    c.resume().catch(() => {}); SFX.forEach((n) => this.load(n)); Object.keys(LOOPS).forEach((n) => this.load(n)); const w = this.want; this.want = null; this.music(w);
    document.addEventListener('visibilitychange', () => { document.hidden ? c.suspend() : c.resume().catch(() => {}); });
  }
  load(n) {
    return this.buf[n] ||= fetch(`audio/${n}.mp3`).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((a) => new Promise((ok, ng) => this.ctx.decodeAudioData(a, ok, ng)))
      .then((b) => { this.buf[n] = b; return b; }).catch(() => { this.buf[n] = null; return null; });
  }
  play(n, rate = 1, vol = 1) {
    const b = this.buf[n]; if (!this.ctx || !b || b.then || !this.seOn) return; const t = this.ctx.currentTime; if (t - (this.last[n] ?? -1) < 0.035) return; this.last[n] = t;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = (VOL[n] ?? 0.65) * vol; s.connect(g); g.connect(this.se); s.start();
  }
  async music(n) {
    if (this.want === n) return; this.want = n; this.fade(); if (!this.ctx || !n) return; const b = await this.load(n); if (this.want !== n || !b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.1; s.loopEnd = 0.1 + LOOPS[n]; s.connect(g); g.connect(this.lp); const t = this.ctx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.25); s.start(0, 0.25); this.cur = { s, g };
  }
  fade(sec = 0.5) { const c = this.cur; if (!c) return; this.cur = null; const t = this.ctx.currentTime; c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(Math.max(0.0001, c.g.gain.value), t); c.g.gain.exponentialRampToValueAtTime(0.0001, t + sec); c.s.stop(t + sec + 0.05); }
  muffle(on) { if (this.ctx) this.lp.frequency.setTargetAtTime(on ? 480 : 20000, this.ctx.currentTime, on ? 0.03 : 0.12); }
  toggle(k) { if (k === 'bgm') { this.bgmOn = !this.bgmOn; if (this.ctx) this.mg.gain.value = this.bgmOn ? 0.5 : 0; } else { this.seOn = !this.seOn; if (this.ctx) this.se.gain.value = this.seOn ? 1 : 0; } }
}
