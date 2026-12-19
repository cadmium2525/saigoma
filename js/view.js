/*
 * 賽独楽：3D 表示（Three.js）。sim.js の状態を読んで描くだけで、勝敗には関わらない。
 */
import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { ARENA } from './sim.js';

export const INK = '#15151f', AI = '#173f80', SHU = '#e0361f', YAMA = '#ffb81c', GOFUN = '#fffdf6';
const ELEV = 1.06;                                   // カメラの見下ろし角（ラジアン）
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), FRONT = V(0, 0, 1);
export const bowlY = (r) => 0.05 * r * r;
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
/* 面の並び（slot）→ 面の向き。となり合う slot は必ず隣の面、3つ先は裏側 */
const SLOT_N = [V(0, 1, 0), V(0, 0, 1), V(1, 0, 0), V(0, -1, 0), V(0, 0, -1), V(-1, 0, 0)];
const BOX_TO_SLOT = [2, 5, 0, 3, 1, 4];              // BoxGeometry の +x -x +y -y +z -z

/* ───────── 絵の具（キャンバスで描くテクスチャ） ───────── */
const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
const tex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } return t; };
function drawPips(g, cx, cy, eye, spread, rad, col, red) {
  for (const [x, y] of PIPS[eye]) {
    g.fillStyle = eye === 1 && red ? red : col; g.beginPath();
    g.arc(cx + x * spread, cy + y * spread, eye === 1 ? rad * 1.75 : rad, 0, 7); g.fill();
  }
}
const SKIN = {
  player: { bg: GOFUN, pip: INK, red: SHU, trail: '#ffffff' },
  wood: { bg: '#c98a3c', pip: '#4a2410', red: '#4a2410', trail: '#ffd79a', grain: '#a96a24' },
  iron: { bg: '#5d6b78', pip: '#f4f7fa', red: '#f4f7fa', trail: '#c6d3de', grain: '#4c5863' },
  oni: { bg: '#d5281c', pip: '#ffc93c', red: '#ffc93c', trail: '#ff6a4a', grain: '#b51c14' },
  tetra: { bg: '#ffc02e', pip: INK, red: SHU, trail: '#ffe08a' },
  tetra2: { bg: '#ff8fab', pip: INK, red: SHU, trail: '#ffc4d3' },
  octa: { bg: '#25a36f', pip: GOFUN, red: GOFUN, trail: '#8fe8c1' },
  dodeca: { bg: '#8a55c8', pip: GOFUN, red: '#ffc93c', trail: '#d0b0f5' },
  icosa: { bg: '#bfeaf5', pip: '#1c3d7a', red: SHU, trail: '#e8fbff' },
};
function faceCanvas(skin, eye, lv = 0) {
  return canvas(192, 192, (g) => {
    g.fillStyle = skin.bg; g.fillRect(0, 0, 192, 192);
    if (skin.grain) { g.strokeStyle = skin.grain; g.lineWidth = 5; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 14 + i * 33); g.bezierCurveTo(60, i * 33 + (i % 2 ? 34 : -4), 130, i * 33 + (i % 2 ? -2 : 36), 192, 16 + i * 33); g.stroke(); } }
    if (lv) { g.strokeStyle = YAMA; g.lineWidth = 5 + lv * 5; g.strokeRect(20, 20, 152, 152); }
    drawPips(g, 96, 96, eye, 43, 17, skin.pip, skin.red);
  });
}
function bowlCanvas() {
  return canvas(1024, 1024, (g) => {
    const S = 1024 / 14.4; g.translate(512, 512);
    g.fillStyle = AI; g.fillRect(-512, -512, 1024, 1024);
    const ring = (r, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * S, 0, 7); g.stroke(); };
    const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r * S, 0, 7); g.fill(); };
    // 青海波
    g.save(); g.beginPath(); g.arc(0, 0, 5.2 * S, 0, 7); g.clip(); disc(5.2, '#1c4a93');
    const R = 46; for (let j = -14; j < 18; j++) for (let i = -8; i < 9; i++) {
      const x = i * R * 2 + (j & 1 ? R : 0), y = j * R * 0.5;
      [[R, '#1c4a93'], [R * 0.72, '#2459a8'], [R * 0.44, '#1c4a93'], [R * 0.18, '#2459a8']].forEach(([q, c]) => { g.fillStyle = c; g.beginPath(); g.arc(x, y + R, q, Math.PI, 0); g.fill(); });
    } g.restore();
    // 雷文の帯
    ring(5.22, 7, GOFUN); ring(6.32, 7, GOFUN);
    const n = 34; g.lineJoin = 'miter'; g.strokeStyle = GOFUN; g.lineWidth = 7;
    for (let i = 0; i < n; i++) { g.save(); g.rotate(i / n * Math.PI * 2); g.translate(0, -5.77 * S); const u = 25; g.beginPath(); g.moveTo(-u, u); g.lineTo(-u, -u); g.lineTo(u, -u); g.lineTo(u, u * 0.62); g.lineTo(-u * 0.36, u * 0.62); g.lineTo(-u * 0.36, -u * 0.3); g.lineTo(u * 0.36, -u * 0.3); g.lineTo(u * 0.36, u * 0.12); g.stroke(); g.restore(); }
    // 底の「赤い1」
    disc(1.5, GOFUN); ring(1.5, 8, INK); ring(1.78, 5, GOFUN); disc(0.82, SHU);
  });
}
const FLOORS = {
  shu: ['#e0361f', '#cf2d18', 'ichi'], yama: ['#ffb81c', '#f5a800', 'uroko'], ai: ['#8d7bd0', '#8170c6', 'uroko'], sumi: ['#2b2336', '#3a2030', 'ichi'], title: ['#e0361f', '#cf2d18', 'ichi'],
};
const floorCanvas = ([a, b, p]) => canvas(128, 128, (g) => {
  g.fillStyle = a; g.fillRect(0, 0, 128, 128); g.fillStyle = b;
  if (p === 'ichi') { g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); } else { for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64]]) { g.beginPath(); g.moveTo(x, y + 64); g.lineTo(x + 32, y); g.lineTo(x + 64, y + 64); g.fill(); } }
});
const brushRing = (col) => canvas(256, 256, (g) => {
  g.translate(128, 128); g.strokeStyle = col; g.lineCap = 'round';
  for (const [r, w, s, e] of [[112, 12, 0, 1.5], [112, 7, 2.2, 3.9], [98, 5, 0.6, 2.4], [112, 9, 4.4, 5.7], [99, 8, 3.6, 5.1], [87, 4, 5.3, 6.5]]) for (let k = 0; k < 14; k++) { g.globalAlpha = (k + 1) / 14; g.lineWidth = w * (0.3 + 0.7 * (k + 1) / 14); g.beginPath(); g.arc(0, 0, r, s + (e - s) * k / 14, s + (e - s) * (k + 1) / 14 + 0.02); g.stroke(); }
});
const raysCanvas = () => canvas(512, 512, (g) => { g.translate(256, 256); g.fillStyle = '#fffdf6'; for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2 + (i % 3) * 0.03, w = 0.018 + (i % 4) * 0.011, r = 128 + (i * 37 % 50); g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a - w) * 400, Math.sin(a - w) * 400); g.lineTo(Math.cos(a + w) * 400, Math.sin(a + w) * 400); g.fill(); } });

/* ───────── 形 ───────── */
const ramp = new THREE.DataTexture(new Uint8Array([150, 205, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const toon = (o) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });
const flat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, ...o });
const boxGeo = new RoundedBoxGeometry(1, 1, 1, 4, 0.15);

/** 多面体：面ごとに UV を割り当て、目（1〜6）の絵を貼る */
function polyGeo(sides) {
  const g = { 4: new THREE.TetrahedronGeometry(1), 8: new THREE.OctahedronGeometry(1), 12: new THREE.DodecahedronGeometry(1), 20: new THREE.IcosahedronGeometry(1) }[sides];
  const p = g.attributes.position, n = p.count, faces = [], uv = new Float32Array(n * 2), kinds = sides === 4 ? 4 : 6;
  const a = V(), b = V(), c = V();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const nn = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    let f = faces.find((q) => q.n.dot(nn) > 0.999); if (!f) faces.push(f = { n: nn, v: [] }); f.v.push(i, i + 1, i + 2);
  }
  faces.forEach((f, k) => {
    f.eye = k % kinds + 1; const ctr = V(); f.v.forEach((i) => ctr.add(a.fromBufferAttribute(p, i))); ctr.copy(f.n).multiplyScalar(f.n.dot(a.fromBufferAttribute(p, f.v[0])));
    const u = a.fromBufferAttribute(p, f.v[0]).clone().sub(ctr), R = u.length(); u.normalize(); const w = f.n.clone().cross(u), cx = ((f.eye - 1) % 3 + 0.5) / 3, cy = 1 - (Math.floor((f.eye - 1) / 3) + 0.5) / 2;
    for (const i of f.v) { a.fromBufferAttribute(p, i).sub(ctr); uv[i * 2] = cx + a.dot(w) / R * 0.15; uv[i * 2 + 1] = cy + a.dot(u) / R * 0.225; }
  });
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.userData.faces = faces; return g;
}
const polyAtlas = (skin, sides) => canvas(768, 512, (g) => {
  const q = { 4: 0.62, 8: 0.62, 12: 0.95, 20: 0.62 }[sides]; g.fillStyle = skin.bg; g.fillRect(0, 0, 768, 512);
  for (let e = 1; e <= 6; e++) drawPips(g, ((e - 1) % 3) * 256 + 128, Math.floor((e - 1) / 3) * 256 + 128, e, 46 * q, 21 * q, skin.pip, skin.red);
});
const polyCache = {};

/** ダイス1個。spin（回転軸）→ tilt（傾き）→ body（本体）の入れ子 */
class Die {
  constructor(kind, sides, r) {
    this.kind = kind; this.sides = sides; this.r = r; this.skin = SKIN[kind]; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.yaw = new THREE.Group(); this.body = new THREE.Group();
    this.root.add(this.tilt); this.tilt.add(this.yaw); this.yaw.add(this.body);
    this.lineMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    if (sides === 6) {
      const s = r * 1.3; this.scale = s; this.mats = BOX_TO_SLOT.map(() => toon({ color: '#fff' })); this.mesh = new THREE.Mesh(boxGeo, this.mats); this.mesh.scale.setScalar(s);
      this.line = new THREE.Mesh(boxGeo, this.lineMat); this.line.scale.setScalar(s * 1.09 + 0.02); this.setFaces([1, 2, 3, 6, 5, 4]);
      this.corner = V(-1, -1, -1).normalize(); this.h = s * 0.8; this.flat = s * 0.5;
    } else {
      const geo = polyCache[sides] ||= polyGeo(sides), s = r * { 4: 1.45, 8: 1.28, 12: 1.12, 20: 1.12 }[sides]; this.scale = s;
      this.mesh = new THREE.Mesh(geo, toon({ map: tex(polyAtlas(this.skin, sides)) })); this.mesh.material.flatShading = true; this.mesh.scale.setScalar(s);
      this.line = new THREE.Mesh(geo, this.lineMat); this.line.scale.setScalar(s * (sides === 4 ? 1.17 : 1.08) + 0.02);
      this.corner = V().fromBufferAttribute(geo.attributes.position, 0).normalize(); this.h = s * 0.96; this.flat = s * { 4: 0.33, 8: 0.577, 12: 0.795, 20: 0.795 }[sides];
    }
    this.body.add(this.mesh, this.line); this.stand = new THREE.Quaternion().setFromUnitVectors(this.corner, V(0, -1, 0)); this.body.quaternion.copy(this.stand);
    if (kind === 'oni') for (const k of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.85, 10), toon({ color: '#ffc93c' })), l = new THREE.Mesh(new THREE.ConeGeometry(0.27, 1.02, 10), this.lineMat); const q = new THREE.Group(); q.add(h, l); q.scale.setScalar(1.2); q.position.set(k * 0.78, 1.42, 0); q.rotation.z = -k * 0.42; this.yaw.add(q); (this.horns ||= []).push(q); }
    this.trail = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat('#fff', { map: tex(brushRing(this.skin.trail)), side: THREE.DoubleSide })); this.trail.rotation.x = -Math.PI / 2; this.trail.scale.setScalar(r * 3.3); this.root.add(this.trail);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 24), flat('#0a1838', { opacity: 0.42 })); this.shadow.rotation.x = -Math.PI / 2;
    this.ph = Math.random() * 6; this.yawV = 0; this.fallT = -1; this.dir = kind === 'player' ? 1 : -1;
  }
  setFaces(faces, lv = {}) {
    this.faces = faces.slice(); const key = faces.map((f) => f + ':' + (lv[f] || 0)).join(); if (key === this.key) return; this.key = key;
    BOX_TO_SLOT.forEach((s, i) => { this.mats[i].map?.dispose(); this.mats[i].map = tex(faceCanvas(this.skin, faces[s], lv[faces[s]] || 0)); this.mats[i].needsUpdate = true; });
  }
  fall(eye) {
    this.fallT = 0; this.from = this.body.quaternion.clone(); this.landed = false;
    let n, aim = UP;
    if (this.sides === 6) n = SLOT_N[Math.max(0, this.faces.indexOf(eye))]; else { const f = this.mesh.geometry.userData.faces.find((q) => q.eye === eye); n = f.n; if (this.sides === 4) aim = V(0, 1 / 3, 0.943); }
    this.to = new THREE.Quaternion().setFromUnitVectors(n, aim);
    if (this.sides === 4) { let best = -2, bq = this.to; for (let i = 0; i < 72; i++) { const q = new THREE.Quaternion().setFromAxisAngle(aim, i / 72 * Math.PI * 2).multiply(this.to); const low = Math.max(...this.mesh.geometry.userData.faces.map((f) => -f.n.clone().applyQuaternion(q).y)); if (low > best) { best = low; bq = q; } } this.to = bq; }
  }
  rise() { this.fallT = -1; this.body.quaternion.copy(this.stand); }
  update(dt, b, t, speed = 1) {
    const r = Math.hypot(b.x, b.z), y = bowlY(Math.min(r, ARENA)), fr = Math.max(0, b.spin / b.max); let up = 0, sq = 1;
    this.shadow.position.set(b.x, y + 0.05, b.z); this.shadow.scale.setScalar(1);
    if (this.fallT >= 0) { // よろけて倒れ、目が上を向く
      this.fallT += dt; const k = Math.min(1, this.fallT / 0.95), e = k * k * (3 - 2 * k); const tum = new THREE.Quaternion().setFromAxisAngle(V(0.5, 0, 1).normalize(), (1 - e) * 5.2);
      this.body.quaternion.copy(this.from).slerp(this.to, e).premultiply(tum); this.yaw.rotation.y += this.yawV * (1 - k) * dt; if (k >= 1) { const q = Math.round(this.yaw.rotation.y / (Math.PI / 2)) * Math.PI / 2; this.yaw.rotation.y += (q * (this.sides === 4 ? 0 : 1) + (this.sides === 4 ? 0 : 0.3) - this.yaw.rotation.y) * Math.min(1, dt * 9); }
      this.tilt.rotation.set(0, 0, 0); up = Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k) * 1.5; this.trail.visible = false;
      this.root.position.set(b.x, y + up + this.h + (this.flat - this.h) * e, b.z); if (this.horns) this.horns.forEach((h) => { h.visible = k < 0.4; }); return;
    }
    this.yawV = this.dir * (5 + 23 * fr) * speed; this.yaw.rotation.y += this.yawV * dt;
    if (b.air > 0) { const k = 1 - b.air / b.airMax; up = Math.sin(Math.min(1, k * 1.04) * Math.PI) * 5.5; this.shadow.scale.setScalar(1 - up * 0.1); }
    const w = 0.05 + (1 - fr) ** 2 * 0.42 + (b.stun > 0 ? 0.35 : 0), lean = Math.min(0.5, Math.hypot(b.vx, b.vz) * 0.028);
    this.ph += dt * (3.2 + 5 * (1 - fr) + (b.stun > 0 ? 6 : 0)); const m = Math.hypot(b.vx, b.vz) || 1;
    this.tilt.rotation.set(Math.sin(this.ph) * w + b.vz / m * lean, 0, Math.cos(this.ph) * w - b.vx / m * lean);
    if (b.tele > 0) sq = 1 + Math.sin(t * 38) * 0.045;
    this.root.position.set(b.x, y + up + this.h, b.z); this.root.scale.setScalar(sq);
    this.trail.visible = fr > 0.04; this.trail.position.y = -this.h * 0.35; this.trail.rotation.z -= this.yawV * 0.55 * dt; this.trail.material.opacity = (0.12 + fr * 0.75) * Math.min(1, speed);
  }
}

/* ───────── 画面 ───────── */
export class View {
  constructor(cv, reduce) {
    this.cv = cv; this.reduce = reduce; this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); this.r.autoClear = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, 1, 1, 200); this.t = 0; this.shake = 0; this.dice = new Map(); this.fx = []; this.ents = new Map();
    const sun = new THREE.DirectionalLight('#fff', 2.5); sun.position.set(-6, 12, 5); this.scene.add(sun, new THREE.AmbientLight('#fff', 1.15));
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial()); this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = -1.2; this.scene.add(this.floor); this.setFloor('title');
    const pts = []; for (let i = 0; i <= 22; i++) { const r = i / 22 * 6.35; pts.push(new THREE.Vector2(r, bowlY(r))); } pts.push(new THREE.Vector2(6.75, 2.75), new THREE.Vector2(6.95, 3.1));
    const bowl = new THREE.LatheGeometry(pts, 72), p = bowl.attributes.position, uv = bowl.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 14.4 + 0.5, -p.getZ(i) / 14.4 + 0.5);
    const inside = new THREE.Mesh(bowl, toon({ map: tex(bowlCanvas()), side: THREE.DoubleSide })); this.scene.add(inside);
    const lipP = [[6.95, 3.1], [7.06, 3.2], [7.2, 3.12], [7.12, 2.8], [6.2, 1.1], [4.4, -0.5], [3.4, -1.1]].map((q) => new THREE.Vector2(...q)); this.scene.add(new THREE.Mesh(new THREE.LatheGeometry(lipP, 72), toon({ color: GOFUN, side: THREE.DoubleSide })));
    const edge = new THREE.Mesh(new THREE.TorusGeometry(7.17, 0.075, 8, 96), new THREE.MeshBasicMaterial({ color: INK })); edge.rotation.x = Math.PI / 2; edge.position.y = 3.06; this.scene.add(edge);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(7.4, 48), flat('#000', { opacity: 0.22 })); sh.rotation.x = -Math.PI / 2; sh.position.set(0.5, -1.15, 0.9); this.scene.add(sh);
    // 火花
    this.N = 220; this.sp = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.15), new THREE.MeshBasicMaterial(), this.N); this.sp.frustumCulled = false; this.sparks = Array.from({ length: this.N }, () => ({ l: 0 })); this.spi = 0; this.m4 = new THREE.Matrix4();
    for (let i = 0; i < this.N; i++) { this.sp.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); this.sp.setColorAt(i, new THREE.Color('#fff')); } this.scene.add(this.sp);
    // 突進の矢印
    const s = new THREE.Shape(); s.moveTo(0, -0.42); s.lineTo(6.2, -0.42); s.lineTo(6.2, -0.95); s.lineTo(7.6, 0); s.lineTo(6.2, 0.95); s.lineTo(6.2, 0.42); s.lineTo(0, 0.42); this.arrowGeo = new THREE.ShapeGeometry(s);
    const c = new THREE.Shape(); c.absarc(0, 0, 0.95, -1.25, 1.25, false); c.absarc(-0.62, 0, 0.98, 0.95, -0.95, true); this.moonGeo = new THREE.ShapeGeometry(c, 14);
    this.ringGeo = new THREE.RingGeometry(0.86, 1, 48); this.discGeo = new THREE.CircleGeometry(1, 40); this.ballGeo = new THREE.SphereGeometry(1, 16, 12); this.plateGeo = new RoundedBoxGeometry(0.2, 1.3, 1.15, 3, 0.08);
    // 目押し用の大きなダイス
    this.rs = new THREE.Scene(); this.rc = new THREE.PerspectiveCamera(26, 1, 0.1, 50); this.rc.position.z = 9; const l2 = new THREE.DirectionalLight('#fff', 2.5); l2.position.set(-3, 5, 7); this.rs.add(l2, new THREE.AmbientLight('#fff', 1.3));
    this.dim = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), flat('#12102a', { opacity: 0.72 })); this.dim.position.z = -6; this.rays = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), flat('#fff', { map: tex(raysCanvas()), opacity: 0.35 })); this.rays.position.z = -5; this.rs.add(this.dim, this.rays);
    this.big = new Die('player', 6, 0.95); this.big.trail.visible = false; this.rs.add(this.big.root); this.reel = null;
    this.resize(); addEventListener('resize', () => this.resize());
  }
  setFloor(k) { const m = this.floor.material; m.map?.dispose(); m.map = tex(floorCanvas(FLOORS[k]), 22); m.needsUpdate = true; this.r.setClearColor(FLOORS[k][0]); }
  resize() {
    const w = innerWidth, h = innerHeight; if (!w || !h) return; this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h, false);
    const a = w / h, tan = Math.tan(12 * Math.PI / 180); this.dist = Math.max(7.2 / (tan * a), 8.9 / tan); this.cam.aspect = a; this.off = Math.round(h * (a < 0.75 ? 0.02 : 0.015)); this.cam.setViewOffset(w, h, 0, this.off, w, h);
    this.rc.aspect = a; this.rc.position.z = a < 0.7 ? 11 : 9; this.rc.updateProjectionMatrix(); this.rays.scale.setScalar(a < 0.7 ? 0.72 : 1); this.aim(0);
  }
  aim(dt) {
    const k = this.shake; this.shake = Math.max(0, k - dt * 2.6); const q = this.reduce ? 0 : k * k * 0.55, d = this.dist * (1 - Math.min(0.05, k * 0.03));
    this.cam.position.set(Math.sin(this.t * 71) * q, Math.sin(ELEV) * d + Math.sin(this.t * 83) * q, Math.cos(ELEV) * d); this.cam.lookAt(Math.sin(this.t * 71) * q, 0.7 + Math.sin(this.t * 97) * q, 0.1);
  }
  toScreen(x, z, y = 1) { const v = V(x, bowlY(Math.hypot(x, z)) + y, z).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  flickDir(dx, dy) { return [dx, dy / Math.sin(ELEV)]; }

  begin(sim, run) {
    this.clear(); for (const b of sim.bodies) { const d = new Die(b.kind, b.side === 'p' ? 6 : b.def.sides, b.r); if (b.side === 'p') d.setFaces(run.faces, run.lv); this.dice.set(b.id, d); this.scene.add(d.root, d.shadow); }
    this.big.setFaces(run.faces, run.lv);
  }
  clear() { for (const d of this.dice.values()) { this.scene.remove(d.root, d.shadow); for (const m of [...(d.mats || [d.mesh.material]), d.trail.material, d.lineMat, d.shadow.material]) { m.map?.dispose(); m.dispose(); } } this.dice.clear(); for (const e of this.ents.values()) this.scene.remove(e); this.ents.clear(); for (const f of this.fx) this.scene.remove(f.m); this.fx.length = 0; this.reel = null; }

  /* ── 効果 ── */
  spark(x, z, n, cols, pw = 1, y = 0.9) {
    const by = bowlY(Math.hypot(x, z)) + y, c = new THREE.Color();
    for (let i = 0; i < n; i++) { const s = this.sparks[this.spi], a = Math.random() * 6.28, v = (3 + Math.random() * 8) * pw; Object.assign(s, { l: 0.35 + Math.random() * 0.4, x, y: by, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * 7 * pw, vz: Math.sin(a) * v, s: 0.6 + Math.random() * 1.2 }); this.sp.setColorAt(this.spi, c.set(cols[i % cols.length])); this.spi = (this.spi + 1) % this.N; } this.sp.instanceColor.needsUpdate = true;
  }
  ring(x, z, r, col, dur = 0.4, y = 0.25) { const m = new THREE.Mesh(this.ringGeo, flat(col, { side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, bowlY(Math.hypot(x, z)) + y, z); this.scene.add(m); this.fx.push({ m, t: 0, dur, f: (k, o) => { o.scale.setScalar(0.3 + r * (1 - (1 - k) ** 3)); o.material.opacity = 1 - k * k; } }); }
  flash(x, z, r, col, dur = 0.22) { const m = new THREE.Mesh(this.ballGeo, flat(col, { opacity: 0.95 })); m.position.set(x, bowlY(Math.hypot(x, z)) + 0.8, z); this.scene.add(m); this.fx.push({ m, t: 0, dur, f: (k, o) => { o.scale.setScalar(r * (0.35 + 0.65 * Math.sqrt(k))); o.material.opacity = 1 - k; } }); }
  ent(id, make) { let e = this.ents.get(id); if (!e) { e = make(); this.ents.set(id, e); this.scene.add(e); } e.userData.seen = this.frame; return e; }

  /* ── 目押し ── */
  reelStart(slot) { const q = new THREE.Quaternion().setFromUnitVectors(SLOT_N[slot], FRONT); this.reel = { q, slot, next: null, k: 1, t: 0, stop: 0 }; this.big.body.quaternion.copy(q); this.big.yaw.rotation.set(0, 0, 0); this.big.tilt.rotation.set(0, 0, 0); }
  reelTo(slot) { const r = this.reel; if (r.to) r.q = r.to; const n = SLOT_N[slot].clone().applyQuaternion(r.q); r.to = new THREE.Quaternion().setFromUnitVectors(n, FRONT).multiply(r.q); r.slot = slot; r.k = 0; }
  reelStop() { this.reel.stop = 0.001; }
  reelEnd() { this.reel = null; }

  render(dt, sim, run, speed) {
    this.t += dt; this.frame = (this.frame || 0) + 1; this.aim(dt);
    if (sim) {
      for (const b of sim.bodies) {
        const d = this.dice.get(b.id); if (!d) continue; if (!b.alive && d.fallT < 0) d.fall(b.eye); if (b.alive && d.fallT >= 0) d.rise(); d.update(dt * (d.fallT >= 0 ? 1 : speed), b, this.t, 1);
        const hot = b.tele > 0 && b.side === 'e'; d.lineMat.color.set(hot ? (b.locked ? '#ffffff' : '#ff2a12') : b.side === 'p' && b.buff > 0 ? '#ff5a1c' : b.guard > 0 ? '#ffc93c' : INK);
        if (hot && /dash|double|triple|shots/.test(b.plan)) {
          const e = this.ent('a' + b.id, () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) g.add(new THREE.Mesh(this.arrowGeo, flat('#ff2a12', { side: THREE.DoubleSide, depthTest: false }))); g.renderOrder = 3; return g; }), three = b.plan === 'shots', k = 1 - b.tele / b.teleMax;
          e.children.forEach((m, i) => { m.visible = three || i === 1; m.rotation.set(-Math.PI / 2, 0, -(b.aim + (three ? (i - 1) * 0.34 : 0))); m.position.set(b.x, bowlY(Math.hypot(b.x, b.z)) + 0.25, b.z); m.scale.set((three ? 0.75 : 1) * Math.min(1, 0.35 + k * 1.2), three ? 0.45 : 1, 1); m.material.opacity = b.locked ? 0.95 : 0.5; m.material.color.set(b.locked ? '#ffdf3d' : '#ff2a12'); });
        }
        if (hot && /slam|rain|ring|guard/.test(b.plan)) { const e = this.ent('p' + b.id, () => new THREE.Mesh(this.ringGeo, flat('#ff2a12', { side: THREE.DoubleSide }))); e.rotation.x = -Math.PI / 2; e.position.set(b.x, bowlY(Math.hypot(b.x, b.z)) + 0.3, b.z); const k = b.tele / b.teleMax; e.scale.setScalar(1.3 + k * 2.6); e.material.opacity = 1 - k * 0.6; }
      }
      const p = sim.p;
      if (p.alive && p.shield > 0) { const e = this.ent('shield', () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const q = new THREE.Group(), m = new THREE.Mesh(this.plateGeo, toon({ color: '#ffc93c' })), l = new THREE.Mesh(this.plateGeo, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); l.scale.set(1.6, 1.12, 1.12); q.add(m, l); q.rotation.y = i * Math.PI / 2; q.children.forEach((o) => { o.position.x = 1.85; }); g.add(q); } return g; }); e.position.set(p.x, bowlY(Math.hypot(p.x, p.z)) + 0.95, p.z); e.rotation.y = this.t * 4; e.scale.setScalar(p.shield < 1 && Math.sin(this.t * 30) > 0 ? 0.85 : 1); }
      for (const s of sim.shots) {
        if (s.kind === 'blade') { const e = this.ent(s.id, () => { const g = new THREE.Group(), a = new THREE.Mesh(this.moonGeo, flat(INK, { side: THREE.DoubleSide })), b = new THREE.Mesh(this.moonGeo, flat('#ffe45c', { side: THREE.DoubleSide })); a.scale.setScalar(1.28); a.position.x = -0.06; b.position.z = 0.03; g.add(a, b); return g; }); e.position.set(s.x, bowlY(Math.hypot(s.x, s.z)) + 0.9, s.z); e.rotation.set(-Math.PI / 2, 0, -Math.atan2(s.vz, s.vx)); }
        else { const e = this.ent(s.id, () => { const g = new THREE.Group(), a = new THREE.Mesh(this.ballGeo, new THREE.MeshBasicMaterial({ color: GOFUN, side: THREE.BackSide })), b = new THREE.Mesh(this.ballGeo, toon({ color: '#ff3b20' })); a.scale.setScalar(0.45); b.scale.setScalar(0.34); g.add(a, b); return g; }); e.position.set(s.x, bowlY(Math.hypot(s.x, s.z)) + 0.65, s.z); }
      }
      for (const z of sim.zones) {
        const k = Math.min(1, z.t / z.delay), col = z.side === 'p' ? '#ffd23d' : '#ff2a12', e = this.ent(z.id, () => { const g = new THREE.Group(); g.add(new THREE.Mesh(this.ringGeo, flat(col, { side: THREE.DoubleSide, depthTest: false })), new THREE.Mesh(this.discGeo, flat(col, { opacity: 0.45, depthTest: false }))); if (z.kind === 'fire') { const f = new THREE.Group(), a = new THREE.Mesh(this.ballGeo, flat('#ff6a1c', { depthWrite: true })), b = new THREE.Mesh(this.ballGeo, flat('#ffe45c', { depthWrite: true })), l = new THREE.Mesh(this.ballGeo, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); a.scale.set(0.5, 0.75, 0.5); l.scale.set(0.6, 0.86, 0.6); b.scale.setScalar(0.34); b.position.set(0, -0.2, 0.3); f.add(a, b, l); g.add(f); } return g; });
        const y = bowlY(Math.hypot(z.x, z.z)) + 0.22; e.children[0].rotation.x = e.children[1].rotation.x = -Math.PI / 2; e.children[0].scale.setScalar(z.r); e.children[1].scale.setScalar(z.r * k); e.position.set(z.x, y, z.z); if (e.children[2]) e.children[2].position.y = 0.6 + (1 - k * k) * 11;
      }
      sim.clones.forEach((c) => { const e = this.ent(c.id, () => { const d = new Die('player', 6, 0.85); d.mats.forEach((m) => { m.color.set('#9fd0ff'); }); d.root.userData.d = d; return d.root; }); e.userData.d.update(dt * speed, { x: c.x, z: c.z, vx: c.vx, vz: c.vz, spin: 1, max: 1, stun: 0, tele: 0, air: 0 }, this.t); });
      if (sim.storm) { const s = sim.storm, e = this.ent('storm', () => { const g = new THREE.Group(), m = tex(brushRing('#ffffff')), m2 = tex(brushRing('#8fd0ff')); for (let i = 0; i < 9; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat('#fff', { map: i % 2 ? m : m2, side: THREE.DoubleSide })); q.rotation.x = -Math.PI / 2; q.position.y = 0.3 + i * 0.62; g.add(q); } return g; }); const k = Math.min(1, s.t * 3, (s.dur - s.t) * 4); e.children.forEach((q, i) => { q.scale.setScalar((2.6 + i * 0.75) * k); q.rotation.z = -this.t * (11 - i * 0.6) + i; q.position.x = Math.sin(this.t * 5 + i * 0.7) * 0.22 * i * 0.4; }); }
    }
    for (const [id, e] of this.ents) if (e.userData.seen !== this.frame) { this.scene.remove(e); this.ents.delete(id); }
    for (const f of this.fx) { f.t += dt; f.f(Math.min(1, f.t / f.dur), f.m); if (f.t >= f.dur) { this.scene.remove(f.m); f.m.material.dispose(); } } this.fx = this.fx.filter((f) => f.t < f.dur);
    const q = new THREE.Quaternion(), pos = V(), sc = V(), e3 = new THREE.Euler(); let any = false;
    for (let i = 0; i < this.N; i++) { const s = this.sparks[i]; if (s.l <= 0) { if (s.on) { s.on = false; any = true; this.sp.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); } continue; } any = s.on = true; s.l -= dt; s.vy -= 24 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const k = Math.max(0, Math.min(1, s.l * 4)) * s.s; this.sp.setMatrixAt(i, this.m4.compose(pos.set(s.x, s.y, s.z), q.setFromEuler(e3.set(s.l * 20, s.l * 14, 0)), sc.set(k, k, k))); } if (any) this.sp.instanceMatrix.needsUpdate = true;
    this.r.clear(); this.r.render(this.scene, this.cam);
    const R = this.reel; if (R) {
      R.t += dt; if (R.to) { R.k = Math.min(1, R.k + dt / Math.max(0.03, (R.period || 0.2) * 0.45)); const e = 1 - (1 - R.k) ** 2; this.big.body.quaternion.copy(R.q).slerp(R.to, e); }
      let s = Math.min(1, R.t * 7); if (R.stop) { R.stop += dt; s = 1 + 0.35 * Math.exp(-R.stop * 9) * Math.cos(R.stop * 26); } this.big.root.scale.setScalar(s); this.big.root.position.y = 0.35; this.big.tilt.rotation.set(R.stop ? -0.12 : -0.2, R.stop ? 0.16 : 0.24, 0);
      this.rays.rotation.z = this.reduce ? 0 : this.t * 0.5; this.rays.position.y = 0.6; this.dim.material.opacity = Math.min(0.74, R.t * 5); this.r.clearDepth(); this.r.render(this.rs, this.rc);
    }
  }
}
export { Die };
