/*
 * 賽独楽：戦闘のロジックだけ（描画・音・画面には触らない）。
 * view.js / main.js は sim.events を読んで演出する。Node でもそのまま動くので、自動対戦で難易度を確認できる。
 */

export const ARENA = 6;          // どんぶりの半径
export const DT = 1 / 120;       // 計算の刻み（秒）
const GRAV = 2.2;                // 中心へ戻る力
const KD = 0.52;                 // ぶつかった速さ → ダメージ

/* ───────── 必殺技（目ごと） ───────── */
export const SKILLS = {
  1: { name: '一閃', desc: '敵へ一直線に突進する' },
  2: { name: '双影', desc: '分身2体が敵を追う' },
  3: { name: '三日月', desc: '追いかける刃を3枚放ち、敵の攻撃を止める' },
  4: { name: '四方固め', desc: '盾4枚で守り、回復する' },
  5: { name: '五月雨', desc: '火の玉を5発落とし、敵の足を止める' },
  6: { name: '六道嵐', desc: '竜巻で敵を巻きこむ' },
};

/* ───────── チンチロ役 ───────── */
export const ROLES = {
  pinzoro: { name: 'ピンゾロ', desc: '敵の回転を4割けずる' },
  zoro: { name: 'ゾロ目', desc: '敵の回転をけずり、自分も回復' },
  shigoro: { name: 'シゴロ', desc: '8秒間、攻撃が2倍' },
  hifumi: { name: 'ヒフミ', desc: '回転を4割回復' },
  pair: { name: 'ふたつ揃い', desc: '気合が半分たまる' },
  none: { name: '役なし', desc: '' },
};
export function judge(eyes) {
  const s = [...eyes].sort((a, b) => a - b), k = s.join('');
  if (k === '111') return 'pinzoro';
  if (s[0] === s[2]) return 'zoro';
  if (k === '456') return 'shigoro';
  if (k === '123') return 'hifumi';
  if (s[0] === s[1] || s[1] === s[2]) return 'pair';
  return 'none';
}

/* ───────── 敵 ───────── */
export const STAGES = [
  { title: '木賽', yomi: 'もくざい', tip: 'まっすぐ突っこんでくる', floor: 'shu',
    foes: [{ kind: 'wood', sides: 6, hp: 130, atk: 0.85, r: 1.06, mass: 0.9, v: 12, iv: 2.5, tele: 1.0, acts: ['dash'] }] },
  { title: '四面賽', yomi: 'しめんさい', tip: '小さくて速い', floor: 'yama',
    foes: [{ kind: 'tetra', sides: 4, hp: 185, atk: 0.95, r: 1.0, mass: 0.7, v: 15.5, iv: 1.7, tele: 0.72, acts: ['dash', 'dash', 'double'] }] },
  { title: '八面賽', yomi: 'はちめんさい', tip: '2回続けて突進する', floor: 'shu',
    foes: [{ kind: 'octa', sides: 8, hp: 290, atk: 1.15, r: 1.12, mass: 1, v: 14, iv: 1.9, tele: 0.75, acts: ['double', 'dash', 'shots'] }] },
  { title: '鉄賽', yomi: 'てつさい', tip: '赤い円の外へ逃げろ', boss: true, floor: 'ai',
    foes: [{ kind: 'iron', sides: 6, hp: 410, atk: 1.35, r: 1.45, mass: 2.6, v: 11.5, iv: 1.9, tele: 0.9, acts: ['slam', 'dash', 'slam', 'double'] }] },
  { title: '四面兄弟', yomi: 'しめんきょうだい', tip: '2体まとめて壁へ飛ばせ', floor: 'yama',
    foes: [
      { kind: 'tetra', sides: 4, hp: 225, atk: 1.15, r: 1.0, mass: 0.7, v: 15.5, iv: 2.3, tele: 0.72, acts: ['dash', 'double'] },
      { kind: 'tetra2', sides: 4, hp: 225, atk: 1.15, r: 1.0, mass: 0.7, v: 15.5, iv: 2.7, tele: 0.72, acts: ['dash', 'shots'] },
    ] },
  { title: '十二面賽', yomi: 'じゅうにめんさい', tip: '目玉を飛ばしてくる', floor: 'shu',
    foes: [{ kind: 'dodeca', sides: 12, hp: 480, atk: 1.45, r: 1.25, mass: 1.2, v: 13.5, iv: 1.5, tele: 0.7, acts: ['shots', 'double', 'ring', 'dash'] }] },
  { title: '二十面賽', yomi: 'にじゅうめんさい', tip: '足を止めるな', floor: 'yama',
    foes: [{ kind: 'icosa', sides: 20, hp: 560, atk: 1.5, r: 1.25, mass: 1.1, v: 15.5, iv: 1.25, tele: 0.62, acts: ['rain', 'double', 'dash', 'ring', 'triple'] }] },
  { title: '鬼賽', yomi: 'おにさい', tip: '頭の上の目を見ろ', boss: true, floor: 'sumi',
    foes: [{ kind: 'oni', sides: 6, hp: 820, atk: 1.5, r: 1.5, mass: 2.4, v: 14, iv: 1.35, tele: 0.72, oni: true, acts: ['dash', 'eye', 'double', 'eye'] }] },
];
/* 鬼賽の目 → 技 */
const ONI = { 1: 'slam', 2: 'double', 3: 'triple', 4: 'guard', 5: 'rain', 6: 'ring' };

/* ───────── 改造 ───────── */
export const newRun = () => ({
  faces: [1, 2, 3, 6, 5, 4],       // 目押しで回る順番（となり合う面どうし）
  lv: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
  atk: 1, mass: 1, max: 100, dashMax: 3, dashRate: 1, gaugeRate: 1, decay: 1,
  eyes: [], roles: 0, best: 0, time: 0, stage: 0, continued: 0,
});
export const PARTS = [
  { id: 'lead', name: '鉛を仕込む', desc: '体当たりの威力 +15%、飛ばされにくくなる', apply: (r) => { r.atk *= 1.15; r.mass *= 1.25; } },
  { id: 'big', name: '重ね塗り', desc: '回転の上限 +18', apply: (r) => { r.max += 18; } },
  { id: 'cord', name: '長い紐', desc: 'フリックの回数 +1', apply: (r) => { r.dashMax += 1; }, limit: 2 },
  { id: 'oil', name: '油をさす', desc: 'フリックの回復 +25%', apply: (r) => { r.dashRate *= 1.25; } },
  { id: 'band', name: '気合の鉢巻', desc: '気合のたまる速さ +25%', apply: (r) => { r.gaugeRate *= 1.25; } },
];
export function offer(run, eye, rnd = Math.random) {
  const own = [...new Set(run.faces)].filter((f) => run.lv[f] < 3);
  const up = own[Math.floor(rnd() * own.length)] ?? run.faces[0];
  const ps = PARTS.filter((p) => !p.limit || run.dashMax < 3 + p.limit);
  const part = ps[Math.floor(rnd() * ps.length)];
  return [
    { type: 'steal', eye, name: `敵の「${eye}」を貼る`, desc: `自分の面を1つ選んで「${eye}」に変える` },
    { type: 'lv', eye: up, name: `「${up}」をみがく`, desc: `${SKILLS[up].name}の威力 +35%（${run.lv[up]}→${run.lv[up] + 1}段）` },
    { type: 'part', part, name: part.name, desc: part.desc },
  ];
}

/** 目押しで1つの面が見えている時間（秒）。回転が速いほど短い */
export const reelPeriod = (frac) => 0.085 + Math.pow(1 - Math.max(0, Math.min(1, frac)), 1.15) * 0.36;

/**
 * 種（seed）から決まる乱数。keys が同じなら、誰の端末でも同じ列になる（今日の賽・挑戦状で条件をそろえるため）
 * FNV-1a で keys をまとめ、mulberry32 で回す
 */
export function seeded(...keys) {
  let h = 2166136261;
  for (const c of keys.join('|')) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const TAU = Math.PI * 2;
const len = Math.hypot;
let uid = 1;

export class Sim {
  constructor(run, stageIndex, wind = 0.6, rnd = Math.random) {
    this.run = run; this.rnd = rnd; this.si = stageIndex; this.stage = STAGES[stageIndex]; this.t = 0; this.over = null; this.events = [];
    this.bodies = []; this.shots = []; this.zones = []; this.clones = []; this.storm = null; this.revived = false;
    this.later = [];
    const spin = run.max * (0.72 + 0.28 * wind);
    this.p = this.add({ side: 'p', kind: 'player', x: 0, z: 3.9, vx: -3, vz: -2, r: 1.06, mass: run.mass, max: run.max, spin, atk: run.atk,
      dashes: run.dashMax, gauge: 40, shield: 0, buff: 0, rush: 0 });
    this.stage.foes.forEach((f, i, a) => {
      const x = a.length > 1 ? (i ? 2.2 : -2.2) : 0;
      this.add({ side: 'e', def: f, kind: f.kind, x, z: -3.9, vx: 3, vz: 2, r: f.r, mass: f.mass, max: f.hp, spin: f.hp, atk: f.atk,
        next: 1.5 + i * 1.1, act: 0, queue: 0, guard: 0 });
    });
  }
  add(b) {
    Object.assign(b, { id: uid++, dash: 0, tele: 0, stun: 0, alive: true, knock: 0, inv: 0, air: 0, ...b });
    this.bodies.push(b); return b;
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  after(sec, fn) { this.later.push({ t: this.t + sec, fn }); }
  get foes() { return this.bodies.filter((b) => b.side === 'e' && b.alive); }
  nearest(x = this.p.x, z = this.p.z) {
    let best = null, bd = 1e9;
    for (const f of this.foes) { const d = len(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  frac(b = this.p) { return Math.max(0, b.spin / b.max); }
  power() { return (0.8 + 0.4 * this.frac()) * (this.p.buff > 0 ? 2 : 1); }

  /* ───── 操作 ───── */
  flick(dx, dz) {
    const p = this.p;
    if (!p.alive || this.over || p.dashes < 1 || p.rush > 0) return false;
    let a = Math.atan2(dz, dx);
    // ゆるい照準補助：敵の方向に近ければ寄せる
    let bend = 0, bd = 0.5;
    for (const f of this.foes) {
      const lead = Math.min(0.3, len(f.x - p.x, f.z - p.z) / 15);
      const ta = Math.atan2(f.z + f.vz * lead - p.z, f.x + f.vx * lead - p.x);
      const d = Math.atan2(Math.sin(ta - a), Math.cos(ta - a));
      if (Math.abs(d) < bd) { bd = Math.abs(d); bend = d; }
    }
    a += bend * 0.75;
    p.dashes -= 1; p.dash = 0.46; p.stun = 0;
    p.vx = Math.cos(a) * 15; p.vz = Math.sin(a) * 15;
    this.emit('dash', { id: p.id, x: p.x, z: p.z });
    return true;
  }
  ready() { return this.p.alive && !this.over && this.p.gauge >= 100 && this.foes.length > 0; }

  special(eye) {
    const p = this.p, lv = 1 + 0.35 * this.run.lv[eye], pw = this.power() * lv;
    p.gauge = 0;
    this.emit('skill', { eye, x: p.x, z: p.z });
    if (eye === 1) { p.rush = 0.9; p.rushDmg = 33 * pw; p.inv = 1; }
    if (eye === 2) for (let i = 0; i < 2; i++) this.clones.push({ id: uid++, x: p.x + (i ? 1 : -1), z: p.z, vx: 0, vz: 0, t: 4.2, cd: 0.2 + i * 0.2, dmg: 3.3 * pw });
    if (eye === 3) for (let i = 0; i < 3; i++) {
      const f = this.nearest(), a = f ? Math.atan2(f.z - p.z, f.x - p.x) + (i - 1) * 0.75 : i;
      this.shots.push({ id: uid++, side: 'p', kind: 'blade', x: p.x, z: p.z, vx: Math.cos(a) * 11, vz: Math.sin(a) * 11, r: 0.5, dmg: 16 * pw, life: 2.4, home: 5.5, daze: 0.5 });
    }
    if (eye === 4) { p.shield = 3; p.shieldDmg = 5 * pw; this.heal(p, 12 * lv); } // 撃ち続けると盾が切れ目なく続くので、短め・半減にとどめる
    if (eye === 5) for (let i = 0; i < 5; i++) this.after(0.12 + i * 0.24, () => {
      const f = this.foes[Math.floor(this.rnd() * this.foes.length)]; if (!f) return;
      const up = f.air > 0 && f.zone; // 跳んでいる敵には、着地点へ着地に合わせて落とす
      const x = up ? f.zone.x : f.x + f.vx * 0.3 + (this.rnd() - 0.5) * 0.7, z = up ? f.zone.z : f.z + f.vz * 0.3 + (this.rnd() - 0.5) * 0.7;
      this.zones.push({ id: uid++, side: 'p', kind: 'fire', x, z, r: 1.5, t: 0, delay: up ? Math.max(0.42, f.air + 0.06) : 0.42, dmg: 12 * pw, daze: 0.4 });
    });
    if (eye === 6) this.storm = { x: 0, z: 0, t: 0, dur: 2.9, tick: 0, dmg: 3.1 * pw, end: 7 * pw };
    this.run.eyes.push(eye);
    if (this.run.eyes.length >= 3) {
      const e = this.run.eyes.splice(0, 3), k = judge(e);
      this.after(0.85, () => this.role(k, e));
    }
  }
  role(k, eyes) {
    if (this.over) return;
    const p = this.p;
    if (k !== 'none' && k !== 'pair') this.run.roles++;
    this.emit('role', { role: k, eyes });
    if (k === 'pinzoro') for (const f of this.foes) this.hurt(f, f.max * 0.4, 'role');
    if (k === 'zoro') { for (const f of this.foes) this.hurt(f, Math.min(70, f.max * 0.22), 'role'); this.heal(p, 25); }
    if (k === 'shigoro') p.buff = 8;
    if (k === 'hifumi') this.heal(p, p.max * 0.4);
    if (k === 'pair') p.gauge = Math.min(100, p.gauge + 50);
  }
  /** 必殺で敵をひるませる。予告中の攻撃はそこで止まる */
  daze(b, sec) { if (!b.alive || b.air > 0) return; if (b.tele > 0) this.emit('cancel', { id: b.id, x: b.x, z: b.z }); b.stun = Math.max(b.stun, sec); b.tele = 0; }
  heal(b, n) { const v = Math.min(n, b.max - b.spin); b.spin += v; if (v > 0.5) this.emit('heal', { id: b.id, n: v, x: b.x, z: b.z }); }

  hurt(b, dmg, how, x = b.x, z = b.z) {
    if (!b.alive || this.over || b.inv > 0 || dmg <= 0) return 0;
    if (b === this.p && b.shield > 0) dmg *= 0.5;
    if (b.guard > 0) dmg *= 0.35;
    b.spin -= dmg;
    if (b === this.p) b.gauge = Math.min(100, b.gauge + dmg * 0.8 * this.run.gaugeRate);
    else { this.run.best = Math.max(this.run.best, dmg); if (how !== 'skill' && how !== 'role') this.p.gauge = Math.min(100, this.p.gauge + dmg * 1.15 * this.run.gaugeRate); }
    this.emit('hurt', { id: b.id, side: b.side, dmg, how, x, z });
    if (b.spin <= 0) this.fall(b);
    return dmg;
  }
  /** 倒れた賽の目を決める乱数。種があるときは、同じ回・同じ相手なら誰が遊んでも同じ目になる */
  roll(b) {
    const r = this.run; if (r.seed == null) return this.rnd();
    const k = b.side === 'p' ? 'p' + (this.pf = (this.pf || 0) + 1) : 'e' + this.bodies.indexOf(b);
    return seeded(r.seed, this.si, r.continued, 'fall', k)();
  }
  fall(b) {
    b.spin = 0; b.alive = false; b.dash = b.tele = 0;
    const faces = b.side === 'p' ? this.run.faces : b.def.sides === 4 ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6];
    const eye = faces[Math.floor(this.roll(b) * faces.length)];
    b.eye = eye;
    this.emit('fall', { id: b.id, side: b.side, eye, x: b.x, z: b.z, chance: b.side === 'p' && !this.revived });
    if (b.side === 'e') { if (!this.foes.length) { this.over = 'win'; this.eye = eye; this.shots.length = this.zones.length = 0; this.emit('win', { eye }); } return; }
    if (!this.revived && eye >= 5) {
      this.revived = true; this.zones.length = 0; this.shots.length = 0;
      this.after(2.1, () => {
        b.alive = true; b.spin = b.max * 0.45; b.inv = 1.5; b.dashes = this.run.dashMax; b.gauge = Math.max(b.gauge, 60);
        for (const f of this.foes) { const d = len(f.x - b.x, f.z - b.z) || 1; f.vx += (f.x - b.x) / d * 12; f.vz += (f.z - b.z) / d * 12; f.stun = 1.2; f.tele = 0; }
        this.emit('revive', { x: b.x, z: b.z });
      });
    } else { this.over = 'lose'; this.emit('lose', { eye, used: this.revived }); }
  }

  /* ───── 1刻み進める ───── */
  step() {
    const dt = DT, p = this.p; this.t += dt;
    if (!this.over) this.run.time += dt;
    for (let i = this.later.length - 1; i >= 0; i--) if (this.later[i].t <= this.t) { const f = this.later.splice(i, 1)[0].fn; f(); }
    const live = p.alive && !this.over;
    if (live) {
      p.dashes = Math.min(this.run.dashMax, p.dashes + dt * 0.64 * this.run.dashRate);
      p.gauge = Math.min(100, p.gauge + dt * 2.4 * this.run.gaugeRate);
      p.spin -= dt * 0.55; if (p.spin <= 0) this.fall(p);
      p.shield = Math.max(0, p.shield - dt); p.buff = Math.max(0, p.buff - dt);
    }
    if (live && p.gauge >= 100 && !p.full) { p.full = true; this.emit('full'); }
    if (p.gauge < 100) p.full = false;

    for (const b of this.bodies) {
      b.inv = Math.max(0, b.inv - dt); b.knock = Math.max(0, b.knock - dt); b.dash = Math.max(0, b.dash - dt);
      if (b.guard > 0) b.guard -= dt;
      if (!b.alive) { b.vx *= 1 - 3 * dt; b.vz *= 1 - 3 * dt; b.x += b.vx * dt; b.z += b.vz * dt; this.wall(b); continue; }
      if (b.side === 'e' && live) this.think(b, dt);
      if (b.stun > 0) b.stun -= dt;
      if (b === p && p.rush > 0) this.rush(dt);
      else if (!(b.air > 0)) {
        const still = b.tele > 0 || b.stun > 0;
        const drag = b.dash > 0 ? 0.5 : b.knock > 0 ? 0.9 : still ? 4 : 1.5;
        const d = len(b.x, b.z) || 1, dir = b.side === 'p' ? 1 : -1;
        if (b.dash <= 0 && !still) {
          b.vx += (-b.x * GRAV + (-b.z / d) * dir * 4.2) * dt; b.vz += (-b.z * GRAV + (b.x / d) * dir * 4.2) * dt;
        }
        b.vx *= 1 - drag * dt; b.vz *= 1 - drag * dt;
      }
      if (!(b.air > 0)) { b.x += b.vx * dt; b.z += b.vz * dt; this.wall(b); }
    }
    for (let i = 0; i < this.bodies.length; i++) for (let j = i + 1; j < this.bodies.length; j++) this.collide(this.bodies[i], this.bodies[j]);
    this.stepShots(dt); this.stepZones(dt); this.stepClones(dt); this.stepStorm(dt);
  }

  wall(b) {
    const d = len(b.x, b.z), lim = ARENA - b.r * 0.72; if (d <= lim) return;
    const nx = b.x / d, nz = b.z / d, vn = b.vx * nx + b.vz * nz;
    b.x = nx * lim; b.z = nz * lim; if (vn <= 0) return;
    b.vx -= 1.75 * vn * nx; b.vz -= 1.75 * vn * nz;
    if (!b.alive) return;
    if (b.knock > 0 && vn > 4.5) { // 飛ばされて壁へ
      const base = b.side === 'e' ? 0.62 * this.run.atk * (this.p.buff > 0 ? 1.5 : 1) : 0.4;
      b.knock = 0; this.emit('wall', { id: b.id, side: b.side, v: vn, x: b.x, z: b.z });
      this.hurt(b, vn * base, 'wall');
      if (b.side === 'e' && !(b.poise > this.t)) { b.stun = Math.max(b.stun, 0.5); b.tele = 0; b.poise = this.t + 3; }
    } else if (b.side === 'e' && b.dash > 0) { // 突進をかわされて自爆
      b.dash = 0; b.queue = 0; b.stun = 1.35; b.next = Math.max(b.next, 1.2); this.emit('miss', { id: b.id, x: b.x, z: b.z });
      this.hurt(b, 3 + b.max * 0.012, 'wall');
    } else if (vn > 6) this.emit('bounce', { id: b.id, x: b.x, z: b.z });
  }

  collide(a, b) {
    if (a.air > 0 || b.air > 0) return;
    const dx = b.x - a.x, dz = b.z - a.z, d = len(dx, dz) || 0.001, min = a.r + b.r;
    if (d >= min) return;
    const nx = dx / d, nz = dz / d, ma = a.mass, mb = b.mass, push = min - d;
    a.x -= nx * push * mb / (ma + mb); a.z -= nz * push * mb / (ma + mb);
    b.x += nx * push * ma / (ma + mb); b.z += nz * push * ma / (ma + mb);
    const va = a.vx * nx + a.vz * nz, vb = b.vx * nx + b.vz * nz, rel = va - vb; if (rel <= 0) return;
    const j = 1.85 * rel / (1 / ma + 1 / mb);
    a.vx -= j / ma * nx; a.vz -= j / ma * nz; b.vx += j / mb * nx; b.vz += j / mb * nz;
    if (a.side === b.side || !a.alive || !b.alive || this.over) return;
    const p = a === this.p ? a : b, e = p === a ? b : a, s = p === a ? 1 : -1;
    const apP = Math.max(0, s * (p === a ? va : vb)), apE = Math.max(0, -s * (p === a ? vb : va));
    const x = (a.x * b.r + b.x * a.r) / min, z = (a.z * b.r + b.z * a.r) / min;
    const px = nx * s, pz = nz * s; // 自分 → 敵
    if (p.rush > 0) {
      p.rush = 0; p.inv = 0.35; p.vx = -px * 5; p.vz = -pz * 5;
      e.vx = px * 21 / Math.sqrt(e.mass); e.vz = pz * 21 / Math.sqrt(e.mass); e.knock = 0.9; e.dash = e.tele = e.queue = 0; e.stun = 0.5;
      this.emit('crash', { x, z, v: 20, special: true }); this.hurt(e, p.rushDmg, 'skill', x, z); return;
    }
    const both = p.dash > 0 && e.dash > 0;
    let dp = KD * apP * p.atk * this.power() * (p.dash > 0 ? 1 : 0.3), de = KD * apE * e.atk * (e.dash > 0 ? 1.15 : 0.3), tag = '';
    if (both) { dp *= 0.65; de *= 0.95; tag = 'clash'; }
    else if (p.dash > 0 && e.stun > 0) { dp *= 1.75; tag = 'open'; }
    else if (p.dash > 0 && e.tele > 0) { dp *= 1.3; tag = 'first'; }
    if (p.dash > 0 && !both) de *= 0.25;
    if (p.shield > 0 && !(e.spike > this.t)) { dp += p.shieldDmg * 0.8; e.spike = this.t + 0.4; } // 盾のトゲは敵1体につき0.4秒に1回（押しつけたままだと毎刻み当たるため）
    if (p.dash > 0 && apP > 5) {
      const k = apP * 0.75 / Math.sqrt(e.mass); e.vx += px * k; e.vz += pz * k; e.knock = 0.75;
      p.vx = p.vx * 0.5 - px * 3; p.vz = p.vz * 0.5 - pz * 3;
      p.dash = 0;
    }
    if (e.dash > 0 && apE > 4) { const k = apE * 0.6 / Math.sqrt(p.mass); p.vx -= px * k; p.vz -= pz * k; p.knock = 0.6; e.dash = 0; }
    if (dp + de > 1) this.emit('crash', { x, z, v: rel, tag, dp, de });
    if (dp > 0.4) this.hurt(e, dp, 'hit', x, z);
    if (de > 0.4 && p.alive) this.hurt(p, de, 'hit', x, z);
  }

  rush(dt) {
    const p = this.p, f = this.nearest(); p.rush -= dt;
    if (!f) { p.rush = 0; return; }
    const d = len(f.x - p.x, f.z - p.z) || 1; p.vx = (f.x - p.x) / d * 24; p.vz = (f.z - p.z) / d * 24;
    if (f.air > 0) f.air = 0.01;
    if (p.rush <= 0) p.inv = 0.2;
  }

  /* ───── 敵の行動 ───── */
  think(b, dt) {
    const f = b.def, p = this.p, rage = f.oni && b.spin < b.max * 0.5 ? 0.72 : 1;
    if (b.air > 0) { // 跳び上がり中 → 着地
      b.air -= dt; const z = b.zone; if (z) { b.x += (z.x - b.x) * 6 * dt; b.z += (z.z - b.z) * 6 * dt; }
      if (b.air <= 0) { b.air = 0; b.vx = b.vz = 0; b.next = 1.1 * rage; b.stun = 0.75; this.emit('slam', { x: b.x, z: b.z }); this.blast(b.x, b.z, 2.6, 17 * f.atk, 'e'); }
      return;
    }
    if (b.stun > 0) return;
    if (b.tele > 0) {
      b.tele -= dt;
      if (b.tele > f.tele * 0.36) { b.aim = Math.atan2(p.z + p.vz * 0.1 - b.z, p.x + p.vx * 0.1 - b.x); } else if (!b.locked) { b.locked = true; this.emit('lock', { id: b.id }); }
      if (b.tele <= 0) this.launch(b);
      return;
    }
    if (b.dash > 0 || b.knock > 0) return;
    b.next -= dt; if (b.next > 0) return;
    if (b.queue > 0) { b.queue--; this.tele(b, 'dash', f.tele * 0.62 * rage); return; }
    const act = f.acts[b.act++ % f.acts.length];
    if (act === 'eye') {
      const eye = 1 + Math.floor(this.rnd() * 6); this.emit('oni', { id: b.id, eye, x: b.x, z: b.z });
      this.tele(b, ONI[eye], 1.0 * rage, eye); return;
    }
    this.tele(b, act, f.tele * rage);
  }
  tele(b, act, t, eye = 0) {
    b.tele = t; b.teleMax = t; b.plan = act; b.locked = false; b.eye = eye;
    b.aim = Math.atan2(this.p.z - b.z, this.p.x - b.x);
    this.emit('tele', { id: b.id, act, t, x: b.x, z: b.z });
  }
  launch(b) {
    const f = b.def, p = this.p, act = b.plan, rage = f.oni && b.spin < b.max * 0.5 ? 0.72 : 1;
    b.tele = 0; b.next = f.iv * rage * (0.85 + this.rnd() * 0.3);
    if (act === 'dash' || act === 'double' || act === 'triple') {
      b.dash = 0.62; b.vx = Math.cos(b.aim) * f.v; b.vz = Math.sin(b.aim) * f.v;
      if (act === 'double') b.queue = 1; if (act === 'triple') b.queue = 2;
      if (act !== 'dash' || b.queue > 0) b.next = 0.55;
      this.emit('edash', { id: b.id, x: b.x, z: b.z });
    }
    if (act === 'shots') for (let i = -1; i <= 1; i++) this.shoot(b, b.aim + i * 0.34, 7.6, 7 * f.atk);
    if (act === 'ring') { const n = f.oni ? 6 : 8; for (let k = 0; k < (f.oni ? 2 : 1); k++) this.after(k * 0.42, () => { if (b.alive) for (let i = 0; i < n; i++) this.shoot(b, b.aim + (i + k * 0.5) / n * TAU, 5.4, 7 * f.atk); }); }
    if (act === 'slam') {
      b.air = 0.95; b.airMax = 0.95; b.zone = { id: uid++, side: 'e', kind: 'shadow', x: p.x + p.vx * 0.25, z: p.z + p.vz * 0.25, r: 2.6, t: 0, delay: 0.95, dmg: 0 };
      const d = len(b.zone.x, b.zone.z); if (d > 4.3) { b.zone.x *= 4.3 / d; b.zone.z *= 4.3 / d; }
      this.zones.push(b.zone); this.emit('jump', { id: b.id });
    }
    if (act === 'rain') for (let i = 0; i < 5; i++) this.after(i * 0.2, () => {
      if (!b.alive || this.over) return; const a = this.rnd() * TAU, q = i % 2 ? 1.6 + this.rnd() * 1.6 : 0.4;
      this.zones.push({ id: uid++, side: 'e', kind: 'fire', x: p.x + p.vx * 0.35 + Math.cos(a) * q, z: p.z + p.vz * 0.35 + Math.sin(a) * q, r: 1.25, t: 0, delay: 0.95, dmg: 10 * f.atk });
    });
    if (act === 'guard') { b.guard = 3.2; this.heal(b, b.max * 0.04); this.emit('guard', { id: b.id }); }
  }
  shoot(b, a, v, dmg) {
    this.shots.push({ id: uid++, side: 'e', kind: 'pip', x: b.x + Math.cos(a) * b.r, z: b.z + Math.sin(a) * b.r, vx: Math.cos(a) * v, vz: Math.sin(a) * v, r: 0.3, dmg, life: 2.6, home: 0 });
    this.emit('shot', { x: b.x, z: b.z });
  }
  blast(x, z, r, dmg, from, daze = 0) {
    for (const t of from === 'e' ? [this.p] : this.foes) {
      const d = len(t.x - x, t.z - z); if (d > r + t.r * 0.45 || t.air > 0) continue;
      const n = d || 1; t.vx += (t.x - x) / n * 8 / Math.sqrt(t.mass); t.vz += (t.z - z) / n * 8 / Math.sqrt(t.mass); t.knock = 0.5;
      this.hurt(t, dmg, from === 'e' ? 'hit' : 'skill'); if (daze) this.daze(t, daze);
    }
  }

  /* ───── 飛び道具・範囲・分身・竜巻 ───── */
  stepShots(dt) {
    for (const s of this.shots) {
      s.life -= dt;
      if (s.home) { const f = this.nearest(s.x, s.z); if (f) { const d = len(f.x - s.x, f.z - s.z) || 1; s.vx += (f.x - s.x) / d * s.home * 12 * dt; s.vz += (f.z - s.z) / d * s.home * 12 * dt; const v = len(s.vx, s.vz); s.vx *= 12 / v; s.vz *= 12 / v; } }
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (len(s.x, s.z) > ARENA + 0.3) s.life = 0;
      for (const t of s.side === 'e' ? [this.p] : this.foes) if (s.life > 0 && t.alive && !(t.air > 0) && len(t.x - s.x, t.z - s.z) < t.r + s.r) {
        s.life = 0; this.emit(s.side === 'p' ? 'blade' : 'pipHit', { x: s.x, z: s.z });
        if (s.side === 'e' && t.dash > 0) { this.emit('parry', { x: s.x, z: s.z }); continue; } // 突進中は弾く
        t.vx += s.vx * 0.22 / t.mass; t.vz += s.vz * 0.22 / t.mass; this.hurt(t, s.dmg, s.side === 'p' ? 'skill' : 'hit', s.x, s.z); if (s.daze) this.daze(t, s.daze);
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }
  stepZones(dt) {
    for (const z of this.zones) { z.t += dt; if (z.t >= z.delay && !z.done) { z.done = true; if (z.kind === 'fire') { this.emit('fire', { x: z.x, z: z.z, r: z.r, side: z.side }); this.blast(z.x, z.z, z.r, z.dmg, z.side, z.daze); } } }
    this.zones = this.zones.filter((z) => !z.done);
  }
  stepClones(dt) {
    for (const c of this.clones) {
      c.t -= dt; c.cd -= dt; const f = this.nearest(c.x, c.z); if (!f || this.over) { c.t = Math.min(c.t, 0.2); continue; }
      const d = len(f.x - c.x, f.z - c.z) || 1; c.vx += (f.x - c.x) / d * 62 * dt; c.vz += (f.z - c.z) / d * 62 * dt; c.vx *= 1 - 2.2 * dt; c.vz *= 1 - 2.2 * dt;
      c.x += c.vx * dt; c.z += c.vz * dt;
      if (c.cd <= 0 && d < f.r + 1.0 && !(f.air > 0)) { c.cd = 0.34; c.vx = -(f.x - c.x) / d * 7 + (this.rnd() - 0.5) * 8; c.vz = -(f.z - c.z) / d * 7 + (this.rnd() - 0.5) * 8; this.emit('slash', { x: (c.x + f.x) / 2, z: (c.z + f.z) / 2 }); this.hurt(f, c.dmg, 'skill'); }
    }
    this.clones = this.clones.filter((c) => c.t > 0);
  }
  stepStorm(dt) {
    const s = this.storm; if (!s) return; s.t += dt; s.tick -= dt;
    for (const f of this.foes) if (!(f.air > 0)) { f.stun = Math.max(f.stun, 0.12); f.tele = 0; const a = Math.atan2(f.z, f.x) + 5.2 * dt, d = len(f.x, f.z), q = d + (1.7 - d) * 3 * dt; f.x = Math.cos(a) * q; f.z = Math.sin(a) * q; f.vx = f.vz = 0; }
    if (s.tick <= 0) { s.tick = 0.3; for (const f of this.foes) if (!(f.air > 0)) this.hurt(f, s.dmg, 'skill'); this.emit('gust', {}); }
    if (s.t >= s.dur || this.over) {
      for (const f of this.foes) if (!(f.air > 0)) { const d = len(f.x, f.z) || 1; f.vx = f.x / d * 15; f.vz = f.z / d * 15; f.knock = 0.8; this.hurt(f, s.end, 'skill'); }
      this.storm = null; this.emit('stormEnd', {});
    }
  }
}
