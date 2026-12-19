/*
 * 賽独楽：進行・操作・画面。戦闘の計算は sim.js、3D は view.js、音は audio.js。
 */
import { Sim, STAGES, SKILLS, ROLES, PARTS, judge, newRun, offer, reelPeriod, seeded, DT } from './sim.js';
import { fmt, kanjiN as KANJI_N, today, dayLabel, dailySeed, randomSeed, grade, readDare, versus, dareSummary, shareText } from './share.js';
import { View, SHU, YAMA, GOFUN } from './view.js';
import { Audio2 } from './audio.js';

const $ = (id) => document.getElementById(id);
const KANJI = ['', '一', '二', '三', '四', '五', '六'];
const CELLS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const eyeHTML = (n, lv = 0) => `<span class="eye e${n}${lv ? ' lv' : ''}" role="img" aria-label="${n}の目">${CELLS[n].map((c) => `<i style="grid-area:${Math.floor(c / 3) + 1}/${c % 3 + 1}"></i>`).join('')}</span>`;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('saigoma.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem('saigoma.' + k) : localStorage.setItem('saigoma.' + k, JSON.stringify(v)); } catch { /* 保存できない環境では何もしない */ } } };
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const audio = new Audio2();
const opt = store.get('opt', { bgm: true, se: true }); audio.bgmOn = opt.bgm; audio.seOn = opt.se;
let seen = store.get('seen', {}), rec = store.get('rec', { stage: 0, time: 0, roles: 0 });

let view, run = null, sim = null, state = 'boot', stT = 0, acc = 0, stop = 0, slow = 1, slowT = 0, paused = false, timers = [], wind = null, reel = null, demo = null, hud = {};
const later = (s, f) => timers.push({ t: s, f });
const show = (id, on = true) => { $(id).hidden = !on; };
const go = (s) => { state = s; stT = 0; };
/* 遊び方ごとに保存場所を分ける：ふつう／今日の賽／挑戦状 */
const SLOT = { normal: 'save', daily: 'save.daily', dare: 'save.dare' }, slot = (r) => SLOT[r.mode] || 'save';
const makeRun = (mode, seed, extra = {}) => ({ ...newRun(), mode, seed, grades: [], ...extra });
const dare = readDare(); // 挑戦状のリンクから開いたとき
let endRes = null;

/* ───────── 題字 ───────── */
function title() {
  timers = []; paused = false; go('title'); ['hud', 'pauseB', 'help', 'pause', 'up', 'end', 'reelUI', 'windUI', 'hint', 'stamp', 'cut', 'eyeTag'].forEach((i) => show(i, false)); show('title'); view.setFloor('title');
  demo = new Sim(newRun(), 4, 1); sim = demo; view.begin(sim, demo.run); audio.muffle(false); audio.music('title');
  const sv = store.get('save', null); show('contB', !!sv); if (sv) $('contB').textContent = `つづきから（第${KANJI_N(sv.stage + (sv.up ? 2 : 1))}戦）`;
  const d = today(), done = store.get('daily', null), ds = store.get('save.daily', null); if (ds && ds.date !== d) store.set('save.daily', null);
  $('dailyB').textContent = done?.date === d ? `今日の賽 済み（${fmt(done.time)}）` : ds?.date === d ? `今日の賽 つづき（第${KANJI_N(ds.stage + (ds.up ? 2 : 1))}戦）` : `今日の賽 ${dayLabel(d)}`;
  show('dare', !!dare); if (dare) { const dv = store.get('save.dare', null); $('dareG').innerHTML = dare.grades.map((g) => eyeHTML(g)).join('') + (dare.grades.length < STAGES.length ? '<span class="eye x"></span>' : ''); $('dareT').textContent = dareSummary(dare); $('dareB').textContent = dv?.seed === dare.seed ? `挑戦のつづき（第${KANJI_N(dv.stage + (dv.up ? 2 : 1))}戦）` : '挑戦を受ける'; }
  $('startB').classList.toggle('main', !dare);
  $('rec').textContent = rec.time ? `最速クリア ${fmt(rec.time)}` : rec.stage ? `これまでの記録 第${KANJI_N(rec.stage)}戦まで` : '';
}

/* ───────── 戦闘の始まり ───────── */
function startStage() {
  store.set(slot(run), run); const st = STAGES[run.stage]; timers = []; slow = 1; slowT = stop = acc = 0; demo = null;
  ['title', 'up', 'end', 'help', 'stamp', 'cut', 'reelUI', 'hint', 'eyeTag'].forEach((i) => show(i, false)); show('hud'); show('bot'); show('pauseB');
  view.setFloor(st.floor); sim = new Sim(run, run.stage, 0.6, run.seed != null ? seeded(run.seed, run.stage, run.continued, 'sim') : Math.random); view.begin(sim, run); sim.p.spin = run.max * 0.03; sim.p.dashes = run.dashMax;
  $('no').textContent = ({ daily: '今日の賽 ', dare: '挑戦状 ' }[run.mode] || '') + (st.boss ? `第${KANJI_N(run.stage + 1)}戦 親玉` : `第${KANJI_N(run.stage + 1)}戦`); $('name').textContent = st.title;
  $('foes').innerHTML = st.foes.map(() => '<div class="bar"><i></i><s></s></div>').join(''); hud = {}; drawSlots(); $('dash').innerHTML = '<i></i>'.repeat(run.dashMax);
  audio.muffle(false); audio.music(st.boss ? 'boss' : 'battle'); if (st.boss) audio.play('oni');
  banner(st.title, st.tip, 1.5); wind = { v: 0, dir: 0, last: null, ang: null, tick: 0, n: 4 }; go('intro');
}
function stepWind() {
  if (state === 'intro') { if (stT > 1.35) { go('wind'); show('windUI'); $('hint').textContent = '指で円を描いて回せ！'; show('hint'); } return; }
  const left = 3 - stT, n = Math.ceil(left); if (n !== wind.n && n > 0) { wind.n = n; $('count').textContent = KANJI[n]; audio.play('count', 1 + (3 - n) * 0.12); }
  $('windArc').style.strokeDasharray = `${wind.v * 100} 100`; sim.p.spin = run.max * (0.03 + 0.97 * wind.v);
  if (left <= 0) {
    show('windUI', false); show('hint', false); $('count').textContent = ''; sim.p.spin = run.max * (0.72 + 0.28 * wind.v); go('fight'); acc = 0;
    audio.play('go'); audio.play('launch'); banner('勝負！', wind.v > 0.95 ? '回転じゅうぶん' : '', 0.8); if (!seen.flick) hint('敵に向かってフリック！', 'flick');
  }
}
function windMove(x, y) {
  const w = wind; if (!w || (state !== 'wind' && state !== 'intro')) return; if (!w.last) { w.last = [x, y]; return; }
  const dx = x - w.last[0], dy = y - w.last[1]; if (Math.hypot(dx, dy) < 7) return; const a = Math.atan2(dy, dx); w.last = [x, y];
  if (w.ang != null) { const d = Math.atan2(Math.sin(a - w.ang), Math.cos(a - w.ang)), q = Math.min(1.1, Math.abs(d)); windAdd(q / (Math.PI * 2) / 6); } w.ang = a;
}
function windAdd(q) { const w = wind; w.v = Math.min(1, w.v + q); w.tick += q; if (w.tick > 0.045) { w.tick = 0; audio.play('wind', 0.8 + w.v * 0.9); } }

/* ───────── 文字の演出 ───────── */
function banner(t, sub = '', d = 1) { const b = $('big'); b.classList.remove('on'); b.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); } b.style.setProperty('--d', d + 's'); void b.offsetWidth; b.classList.add('on'); }
let hintKey = null;
function hint(t, key) { if (seen[key]) return; hintKey = key; $('hint').textContent = t; show('hint'); }
function hintDone(key) { if (!seen[key]) { seen[key] = 1; store.set('seen', seen); } if (hintKey === key) { hintKey = null; show('hint', false); } }
const pool = []; let pi = 0; for (let i = 0; i < 18; i++) { const b = document.createElement('b'); $('floats').append(b); pool.push(b); }
function float(x, z, text, { size = 26, col = GOFUN, y = 1.6, dur = 0.75, rise = 46 } = {}) {
  const [sx, sy] = view.toScreen(x, z, y), b = pool[pi]; pi = (pi + 1) % pool.length; b.textContent = text; b.style.fontSize = size + 'px'; b.style.color = col;
  const w = size * String(text).length * 0.5, X = Math.max(8, Math.min(innerWidth - w * 2 - 8, sx - w)), r = (Math.random() - 0.5) * 14; b.getAnimations().forEach((a) => a.cancel());
  b.animate([{ opacity: 1, transform: `translate(${X}px,${sy}px) rotate(${r}deg) scale(1.7)` }, { opacity: 1, transform: `translate(${X}px,${sy - rise * 0.6}px) rotate(${r}deg) scale(1)`, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: `translate(${X}px,${sy - rise}px) rotate(${r}deg)` }], { duration: dur * 1000, easing: 'ease-out' });
}
function cutin(left, text, gold) { const c = $('cut'); c.hidden = true; $('cutN').innerHTML = left; $('cutT').textContent = text; c.classList.toggle('gold', !!gold); void c.offsetWidth; c.hidden = false; later(0.64, () => { c.hidden = true; }); }
const shake = (k) => { view.shake = Math.min(1.5, Math.max(view.shake, k)); };
const hitstop = (s) => { stop = Math.max(stop, reduce ? s * 0.5 : s); };
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* 非対応 */ } };

/* ───────── ロジックの出来事 → 演出 ───────── */
const SPK = ['#ffffff', YAMA, '#ff7a1a'];
function onEvent(e) {
  const A = audio, p = sim.p, body = e.id != null && sim.bodies.find((b) => b.id === e.id);
  switch (e.type) {
    case 'dash': A.play('dash', 0.95 + Math.random() * 0.15); view.ring(e.x, e.z, 1.5, GOFUN, 0.28); hud.flicks = (hud.flicks || 0) + 1; break;
    case 'edash': A.play('edash'); break;
    case 'tele': A.play('warn', body?.def.tele < 0.75 ? 1.15 : 1); if (seen.flick) hint('黄色になったら横へフリックでよける', 'dodge'); break;
    case 'crash': {
      const k = Math.min(1.2, e.v / 20), big = e.v > 12 || e.special; A.play(big ? 'heavy' : Math.random() < 0.5 ? 'hit1' : 'hit2', 0.9 + Math.random() * 0.25, 0.45 + k * 0.6);
      view.spark(e.x, e.z, Math.round(5 + k * 20), SPK, 0.6 + k * 0.7); if (big) { view.flash(e.x, e.z, 1.2 + k, '#fff'); view.ring(e.x, e.z, 2.4 * k, GOFUN, 0.3, 0.8); shake(0.35 + k * 0.5); hitstop(e.special ? 0.12 : 0.045 + k * 0.035); buzz(18); }
      const tag = { clash: '激突！', first: '先手！', open: 'すきあり！' }[e.tag]; if (tag && e.v > 8) float(e.x, e.z, tag, { size: 33, col: YAMA, y: 2.6, dur: 0.9 }); break;
    }
    case 'hurt':
      if (e.dmg >= 1) float(e.x + (Math.random() - 0.5) * 0.8, e.z, Math.round(e.dmg), { size: Math.min(58, 22 + e.dmg * 0.9), col: e.side === 'e' ? GOFUN : '#ff8a70' });
      if (e.side === 'p' && e.dmg > 2) { const v = $('vig'); v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); buzz(30); } if (e.side === 'e' && e.how === 'hit') hintDone('flick'); break;
    case 'wall': A.play('wall', e.side === 'e' ? 1 : 1.2); shake(0.75); hitstop(0.05); view.spark(e.x, e.z, 16, ['#ffffff', '#2459a8', YAMA], 0.9); view.ring(e.x, e.z, 2.2, e.side === 'e' ? YAMA : SHU, 0.35, 0.6); if (e.side === 'e') float(e.x, e.z, '壁ドン！', { size: 36, col: YAMA, y: 2.8, dur: 1 }); break;
    case 'miss': A.play('stun'); A.play('wall', 1.3, 0.6); hintDone('dodge'); view.spark(e.x, e.z, 10, SPK, 0.7); float(e.x, e.z, '目を回した', { size: 25, y: 2.6, dur: 1.1 }); break;
    case 'bounce': A.play('hit2', 0.75, 0.5); break;
    case 'full': A.play('full'); hint('気合が満タン！ 画面をタップ', 'tap'); view.ring(p.x, p.z, 2.4, YAMA, 0.45); break;
    case 'skill': skillFx(e.eye, p); break;
    case 'blade': A.play('blade', 0.9 + Math.random() * 0.3); view.spark(e.x, e.z, 8, ['#ffe45c', '#ffffff'], 0.8); hitstop(0.03); break;
    case 'slash': A.play('hit1', 1.4, 0.8); view.spark(e.x, e.z, 5, ['#9fd0ff', '#ffffff'], 0.6); break;
    case 'fire': A.play('boom', 0.9 + Math.random() * 0.25); view.flash(e.x, e.z, e.r * 1.15, e.side === 'p' ? '#ffb02a' : '#ff5a2a', 0.28); view.ring(e.x, e.z, e.r * 1.3, '#fff', 0.35); view.spark(e.x, e.z, 14, ['#ff6a1c', '#ffe45c', '#ffffff'], 1); shake(0.35); break;
    case 'gust': view.spark(Math.random() - 0.5, Math.random() - 0.5, 8, ['#ffffff', '#8fd0ff'], 1.3, 2); shake(0.2); break;
    case 'stormEnd': A.play('slam', 1.2); shake(0.8); view.ring(0, 0, 6, '#fff', 0.5); break;
    case 'jump': A.play('edash', 0.8); break;
    case 'slam': A.play('slam'); shake(1.2); hitstop(0.06); view.ring(e.x, e.z, 3, SHU, 0.5); view.ring(e.x, e.z, 2, '#fff', 0.35); view.spark(e.x, e.z, 26, ['#ffffff', '#5d6b78', YAMA], 1.1); buzz(40); break;
    case 'shot': A.play('shot', 0.9 + Math.random() * 0.2); break;
    case 'pipHit': view.spark(e.x, e.z, 6, [SHU, '#fff'], 0.6); break;
    case 'cancel': A.play('stun', 1.25, 0.7); float(e.x, e.z, '止めた', { size: 28, col: YAMA, y: 4, dur: 0.9 }); break;
    case 'parry': A.play('blade', 1.3); float(e.x, e.z, 'はじいた', { size: 22, dur: 0.6 }); break;
    case 'guard': A.play('guard'); float(body.x, body.z, '守り', { size: 30, y: 3 }); break;
    case 'oni': A.play('oni', 1.1, 0.8); hud.oni = { id: e.id, t: 1.5 }; $('eyeTag').innerHTML = eyeHTML(e.eye); show('eyeTag'); break;
    case 'heal': if (body === p) A.play('heal'); float(e.x, e.z, '+' + Math.round(e.n), { size: 34, col: '#9df0b8', y: 2.4, dur: 1 }); break;
    case 'role': roleFx(e); break;
    case 'fall': if (e.side === 'e') { A.play('ko'); shake(1.2); hitstop(0.14); view.flash(e.x, e.z, 2.6, '#fff', 0.35); view.spark(e.x, e.z, 40, SPK, 1.2); view.ring(e.x, e.z, 4, GOFUN, 0.6); } else { A.play('fall'); A.muffle(true); shake(0.8); show('hint', false); if (e.chance) banner('五か六が出れば…', '起き上がれる', 1.5); } slow = 0.3; slowT = 0.75; break;
    case 'win': win(e.eye); break;
    case 'revive': show('stamp', false); A.muffle(false); A.play('revive'); A.play('launch'); view.ring(e.x, e.z, 6, GOFUN, 0.6); view.flash(e.x, e.z, 2.4, '#fff', 0.4); shake(1); banner('起き上がり！', '', 1); break;
    case 'lose': lose(e); break;
  }
  if (e.type === 'fall' && e.side === 'p') later(1.0, () => { stamp(e.eye); audio.play('stop'); });
}
function skillFx(eye, p) {
  audio.play('s' + eye); const c = { 1: SHU, 2: '#9fd0ff', 3: '#ffe45c', 4: YAMA, 5: '#ff6a1c', 6: '#ffffff' }[eye];
  view.ring(p.x, p.z, 3.4, c, 0.5); view.spark(p.x, p.z, 18, [c, '#ffffff'], 1); view.flash(p.x, p.z, 1.8, c, 0.25); shake(0.5);
}
function roleFx(e) {
  const r = ROLES[e.role]; drawSlots(e.eyes); later(1.1, () => drawSlots()); if (e.role === 'none') { audio.play('back'); return; }
  if (e.role === 'pair') { audio.play('full'); float(sim.p.x, sim.p.z, 'ふたつ揃い 気合+50', { size: 23, col: YAMA, y: 3, dur: 1.2 }); return; }
  audio.play('role'); if (/zoro/.test(e.role)) audio.play('rolebig'); shake(0.7); stop = 0.55; cutin(e.eyes.map((n) => eyeHTML(n)).join(''), r.name, true); view.ring(0, 0, 6, YAMA, 0.7); view.spark(sim.p.x, sim.p.z, 40, [YAMA, '#fff', SHU], 1.3);
}
function stamp(n) { const s = $('stamp'); s.hidden = true; s.innerHTML = eyeHTML(n); void s.offsetWidth; s.hidden = false; }

/* ───────── 目押し ───────── */
function startReel() {
  const i = Math.floor(Math.random() * 6); reel = { i, t: 0, period: reelPeriod(sim.frac()), n: 0, done: false }; go('reel'); hintDone('tap'); audio.muffle(true); audio.play('full');
  view.reelStart(i); view.reel.period = reel.period; const [a, b] = run.eyes;
  $('strip').innerHTML = run.faces.map((f) => { const k = run.eyes.length === 2 ? judge([a, b, f]) : 'none'; return `<div>${eyeHTML(f, run.lv[f])}<small>${k === 'none' ? '' : k === 'pair' ? '揃い' : ROLES[k].name}</small></div>`; }).join('');
  pool.forEach((q) => q.getAnimations().forEach((a) => a.cancel())); // 直前の「壁ドン！」などを大きな賽に重ねない
  $('big').classList.remove('on'); $('reelT').textContent = 'ねらった目でタップ'; $('reelS').innerHTML = [0, 1, 2].map((k) => run.eyes[k] ? eyeHTML(run.eyes[k]) : '<span class="eye no"></span>').join(''); show('hint', false); show('bot', false); show('reelUI'); mark();
}
const mark = () => [...$('strip').children].forEach((d, k) => d.classList.toggle('on', k === reel.i));
function stepReel(dt) {
  if (reel.done) return; reel.t += dt; const n = Math.floor(reel.t / reel.period); while (reel.n < n) { reel.n++; reel.i = (reel.i + 1) % 6; view.reelTo(reel.i); audio.play('reel', 1 + (reel.i % 3) * 0.06); } mark(); if (reel.t > 5) stopReel();
}
function stopReel() {
  if (reel.done || reel.t < 0.22) return; reel.done = true;
  if (reel.t % reel.period < 0.045 && reel.n > 0) { reel.i = (reel.i + 5) % 6; view.reelTo(reel.i); } // 押した瞬間に見えていた目を優先（表示と指の遅れぶん）
  mark(); view.reelStop(); const eye = run.faces[reel.i]; audio.play('stop'); buzz(25); $('reelT').textContent = `${KANJI[eye]}の目`;
  later(0.42, () => { view.reelEnd(); show('reelUI', false); show('bot'); cutin(eyeHTML(eye), SKILLS[eye].name); audio.muffle(false); go('skill'); });
  later(0.8, () => { sim.special(eye); drawSlots(); go('fight'); acc = 0; });
}

/* ───────── 決着 ───────── */
function win(eye) {
  audio.fade(1.2); audio.want = null; show('hint', false); show('eyeTag', false); hud.oni = null; const last = run.stage === STAGES.length - 1;
  later(1.5, () => { stamp(eye); audio.play('stop'); audio.play(last ? 'clear' : 'win'); banner(last ? '天下一' : '勝ち！', '', 1.7); go('won'); });
  (run.grades ??= [])[run.stage] = grade(sim.p.spin / sim.p.max); // その戦いの出来を目で残す（シェアの並び）
  if (!last) { run.up = offerFor(eye); store.set(slot(run), run); } // 改造を選ぶ前に閉じても、勝ちと候補を失わない
  later(3.3, () => { show('stamp', false); if (last) return finish(true); upgrade(eye); });
}
function lose() { audio.fade(1); audio.want = null; later(2.3, () => { audio.play('lose'); banner('止まった', '', 1.6); go('won'); }); later(3.9, () => { show('stamp', false); finish(false); }); }

/* 改造の候補は保存できる形（部品は id）で run.up に持つ。読みこみ直しで候補が変わらないように */
const offerFor = (eye) => ({ eye, cs: offer(run, eye, run.seed != null ? seeded(run.seed, run.stage, 'offer') : Math.random).map((c) => (c.part ? { ...c, part: c.part.id } : c)) });
function upgrade(eye) {
  run.up ??= offerFor(eye); const cs = run.up.cs.map((c) => (c.type === 'part' ? { ...c, part: PARTS.find((q) => q.id === c.part) } : c));
  go('up'); show('hud', false); show('pauseB', false); audio.muffle(false); audio.music('rest');
  $('wonEye').innerHTML = eyeHTML(eye); $('wonT').textContent = `${STAGES[run.stage].title}に勝った`; show('upA'); show('upB', false); show('up'); $('up').scrollTop = 0;
  const ic = { lead: '鉛', big: '塗', cord: '紐', oil: '油', band: '気' };
  $('cards').innerHTML = cs.map((c) => `<button class="card"><div class="ic">${c.type === 'part' ? `<b style="font-size:44px">${ic[c.part.id]}</b>` : eyeHTML(c.eye, c.type === 'lv')}</div><div><b>${c.name}</b><small>${c.desc}</small></div></button>`).join('');
  [...$('cards').children].forEach((el, k) => el.addEventListener('click', () => {
    const c = cs[k]; audio.play('ok'); if (c.type === 'steal') { net(eye); return; }
    if (c.type === 'lv') run.lv[c.eye]++; else c.part.apply(run); next();
  }));
}
/* 展開図：slot 0=上 1=前 2=右 3=下 4=後 5=左 */
const NET = [[0, 2, 1], [5, 1, 2], [1, 2, 2], [2, 3, 2], [4, 4, 2], [3, 2, 3]];
function net(eye) {
  show('upA', false); show('upB'); $('netT').textContent = `「${eye}」を貼る面を選ぶ`;
  $('net').innerHTML = NET.map(([s, c, r]) => `<button data-s="${s}" style="grid-area:${r}/${c}" aria-label="${run.faces[s]}の面">${eyeHTML(run.faces[s], run.lv[run.faces[s]])}</button>`).join('');
  [...$('net').children].forEach((b) => b.addEventListener('click', () => { run.faces[+b.dataset.s] = eye; b.innerHTML = eyeHTML(eye, run.lv[eye]); [...$('net').children].forEach((q) => { q.disabled = true; }); $('netX').hidden = true; setTimeout(() => { $('netX').hidden = false; next(); }, 450); }));
}
function next() { delete run.up; audio.play('forge'); run.stage++; startStage(); }
/* 戦いの途中で離れたときは、その時点の run を残す（使った時間も含めて）。改造画面は win() で保存済み */
function saveNow() { if (!run || demo || !/intro|wind|fight|reel|skill|won/.test(state) || (sim?.over === 'win' && !run.up)) return; store.set(slot(run), run); }

function finish(clear) {
  const done = clear ? 8 : run.stage, best = clear && !run.continued && (!rec.time || run.time < rec.time);
  rec.stage = Math.max(rec.stage, done); rec.roles = Math.max(rec.roles, run.roles); if (best) rec.time = run.time; store.set('rec', rec); store.set(slot(run), clear ? null : run);
  const res = { mode: run.mode || 'normal', seed: run.seed ?? null, date: run.date, clear, stage: run.stage, time: run.time, continued: run.continued, roles: run.roles, best: run.best, grades: (run.grades || []).filter(Boolean), dare: run.dare || null };
  if (clear && res.mode === 'daily') store.set('daily', res); // 今日の賽は、全クリアした最初の結果を残す
  showEnd(res, best);
}
/** 結果の画面。今日の賽を遊び終えたあと、題字から開き直すときにも使う */
function showEnd(res, best = false) {
  endRes = res; go('end'); ['title', 'hud', 'pauseB'].forEach((i) => show(i, false)); audio.muffle(false); audio.music('rest');
  const clear = res.clear, v = res.dare ? versus(res, res.dare) : null;
  $('endM').textContent = res.mode === 'daily' ? `今日の賽 ${dayLabel(res.date)}` : res.mode === 'dare' ? '挑戦状' : ''; show('endM', res.mode !== 'normal');
  $('endG').innerHTML = res.grades.map((g) => eyeHTML(g)).join('') + (clear ? '' : '<span class="eye x"></span>');
  $('endT').textContent = clear ? '天下一の賽' : `第${KANJI_N(res.stage + 1)}戦で止まった`;
  $('endP').textContent = (v == null ? '' : v > 0 ? '挑戦状に勝った！ ' : v < 0 ? '挑戦状に負けた。' : '挑戦状と引き分け。') + (clear ? (best ? '最速記録！ 八つの賽をすべて倒した。' : '八つの賽をすべて倒した。') : `相手は${STAGES[res.stage].title}。${['回転が残るうちに必殺を使おう。', '速い相手は、よけてから当てるのが近道。', '2回目の突進までよけきろう。', '赤い円が出たら、その外へ弾く。', '竜巻と五月雨は2体まとめて当たる。', '弾は、弾いている間ならはじける。', '足もとの円から出続けよう。', '頭の上の1は跳び、2と3は連続突進。'][res.stage]}`);
  const L = [['倒した数', `${clear ? 8 : res.stage} / 8`], ['戦った時間', fmt(res.time)], ['決めた役', res.roles + '回'], ['最大の一撃', Math.round(res.best)]]; if (res.continued) L.push(['再挑戦', res.continued + '回']); if (res.dare) L.push(['挑戦者', dareSummary(res.dare)]);
  $('endL').innerHTML = L.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  $('retryB').textContent = !clear ? 'この敵に再挑戦' : res.mode === 'dare' ? 'もう一度挑む' : 'もう一度はじめから'; show('retryB', !(clear && res.mode === 'daily'));
  $('copyB').textContent = res.mode === 'daily' || res.seed == null ? '結果をシェア' : '挑戦状を送る'; show('end'); $('end').scrollTop = 0;
}
/** シェア：スマホなどは共有の画面を開き、できなければ文をコピーする */
async function share() {
  const text = shareText(endRes), b = $('copyB');
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); b.textContent = 'コピーした（貼りつけてシェア）'; } catch { b.textContent = 'コピーできませんでした'; }
}

/* ───────── 戦闘中の数字 ───────── */
function drawSlots(hold) { const e = hold || run.eyes; $('slots').innerHTML = [0, 1, 2].map((i) => e[i] ? eyeHTML(e[i]) : '<span class="eye no"></span>').join(''); }
function drawHud(dt) {
  const p = sim.p, set = (k, v, f) => { if (hud[k] !== v) { hud[k] = v; f(v); } }, fr = Math.max(0, p.spin / p.max);
  set('sp', Math.round(fr * 200), (v) => { $('spin').style.transform = $('ghost').style.transform = `scaleX(${v / 200})`; }); set('sn', Math.ceil(p.spin), (v) => { $('spinN').textContent = v; });
  const low = state === 'fight' && p.alive && fr < 0.28; set('low', low, (v) => $('spin').parentNode.classList.toggle('low', v)); set('buff', p.buff > 0, (v) => $('spin').parentNode.classList.toggle('buff', v));
  // 矢印が黄色（よける合図）の間は、浮かぶ文字を薄くして矢印を隠さない
  set('lock', state === 'fight' && sim.foes.some((f) => f.tele > 0 && f.locked && /dash|double|triple|shots/.test(f.plan)), (v) => $('floats').classList.toggle('dim', v));
  set('g', Math.round(p.gauge), (v) => $('gauge').style.setProperty('--g', v + '%')); set('full', p.gauge >= 100, (v) => $('gauge').classList.toggle('full', v));
  for (let i = 0; i < run.dashMax; i++) set('d' + i, Math.round(Math.max(0, Math.min(1, p.dashes - i)) * 20) * 5, (v) => $('dash').children[i]?.style.setProperty('--f', v + '%'));
  sim.bodies.filter((b) => b.side === 'e').forEach((b, i) => set('e' + i, Math.round(Math.max(0, b.spin / b.max) * 300), (v) => { const el = $('foes').children[i]; if (el) { el.children[0].style.transform = el.children[1].style.transform = `scaleX(${v / 300})`; } }));
  if (low) { hud.beat = (hud.beat || 0) - dt; if (hud.beat <= 0) { hud.beat = 1.1; audio.play('low'); } }
  if (hud.oni) { const b = sim.bodies.find((q) => q.id === hud.oni.id); hud.oni.t -= dt; if (hud.oni.t <= 0 || !b?.alive) { hud.oni = null; show('eyeTag', false); } else { const [x, y] = view.toScreen(b.x, b.z, 4.4); $('eyeTag').style.transform = `translate(${x - 29}px,${y - 58}px)`; } }
}

/* ───────── 毎フレーム ───────── */
function frame(dt) {
  if (paused) { view.render(0, sim, run, 0); return; }
  stT += dt; for (const t of [...timers]) { t.t -= dt; if (t.t <= 0) { timers.splice(timers.indexOf(t), 1); t.f(); } }
  if (demo && sim === demo) { // 題字の後ろで勝手に回る
    demo.p.spin = demo.p.max; demo.bodies.forEach((b) => { b.spin = b.max; b.next = 9; b.alive = true; }); if (Math.random() < dt * 0.5) { const f = demo.nearest(); demo.p.dashes = 3; demo.flick(f.x - demo.p.x, f.z - demo.p.z); }
    acc += dt; while (acc > DT) { acc -= DT; demo.step(); } for (const e of demo.events) if (e.type === 'crash' && e.v > 6) view.spark(e.x, e.z, 8, SPK, 0.7); demo.events.length = 0; view.render(dt, demo, demo.run, 1); return;
  }
  if (state === 'intro' || state === 'wind') stepWind(); if (state === 'reel') stepReel(dt);
  let sp = 0.12;
  if (state === 'fight' || state === 'won') {
    if (slowT > 0) { slowT -= dt; if (slowT <= 0) slow = 1; } if (stop > 0) { stop -= dt; sp = 0.02; } else { sp = slow; acc = Math.min(0.1, acc + dt * slow); while (acc >= DT && stop <= 0 && (state === 'fight' || state === 'won')) { acc -= DT; sim.step(); if (sim.events.length) { const ev = sim.events.splice(0); ev.forEach(onEvent); } } }
  } else if (state === 'intro' || state === 'wind') sp = 1;
  if (!$('hud').hidden) drawHud(dt); view.render(dt, sim, run, sp);
}
let prev = 0; const loop = (t) => { const dt = Math.min(0.05, (t - prev) / 1000 || 0); prev = t; frame(dt); requestAnimationFrame(loop); };

/* ───────── 操作 ───────── */
let ptr = null;
function tap() { if (state === 'reel') { stopReel(); return; } if (state === 'fight' && !sim.over) { if (sim.ready()) startReel(); else { const g = $('gauge'); g.classList.remove('ng'); void g.offsetWidth; g.classList.add('ng'); } } }
const pad = $('pad');
pad.addEventListener('pointerdown', (e) => { audio.unlock(); if (ptr && state !== 'reel') return; ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), done: false }; try { pad.setPointerCapture(e.pointerId); } catch { /* 合成イベント */ } if (state === 'reel') { tap(); ptr.done = true; } if (wind) wind.last = wind.ang = null; });
pad.addEventListener('pointermove', (e) => {
  if (!ptr || e.pointerId !== ptr.id) return; if (state === 'wind' || state === 'intro') { const list = e.getCoalescedEvents?.(); for (const q of list?.length ? list : [e]) windMove(q.clientX, q.clientY); ptr.done = true; return; }
  if (ptr.done || state !== 'fight') return; const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; if (Math.hypot(dx, dy) > 30) { ptr.done = true; sim.flick(...view.flickDir(dx, dy)); }
});
const up = (e) => { if (!ptr || e.pointerId !== ptr.id) return; const q = ptr; ptr = null; if (!q.done && e.type === 'pointerup' && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 16 && performance.now() - q.t < 450) tap(); };
pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
document.addEventListener('touchend', () => audio.unlock(), { passive: true }); document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('contextmenu', (e) => e.preventDefault());
const KEY = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }, held = new Set();
addEventListener('keydown', (e) => {
  audio.unlock(); const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (e.target.closest?.('button') && (k === ' ' || k === 'Enter')) return;
  if (k === 'Escape' || k === 'p') { if (/fight|wind|intro/.test(state)) pause(!paused); return; } if (e.repeat || paused) return;
  if (k === ' ') { e.preventDefault(); if (state === 'wind' || state === 'intro') windAdd(0.07); else tap(); return; }
  if (KEY[k]) { e.preventDefault(); held.add(k); if (state === 'wind' || state === 'intro') windAdd(0.05); else if (state === 'fight') { let x = 0, y = 0; held.forEach((q) => { x += KEY[q][0]; y += KEY[q][1]; }); if (x || y) sim.flick(x, y); } }
});
addEventListener('keyup', (e) => held.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));

function pause(on) { paused = on; show('pause', on); $('bgmB').textContent = `音楽：${audio.bgmOn ? 'あり' : 'なし'}`; $('seB').textContent = `効果音：${audio.seOn ? 'あり' : 'なし'}`; audio.play(on ? 'cur' : 'ok'); }
const click = (id, f) => $(id).addEventListener('click', () => { audio.unlock(); f(); });
/** 保存した run から再開する。戦いの途中から始め直すのは、再挑戦と同じ扱い */
function resume(sv) {
  run = { ...makeRun('normal', null), ...sv };
  if (run.up) { show('title', false); upgrade(run.up.eye); return; }
  run.continued++; run.eyes = []; startStage();
}
click('startB', () => { audio.play('ok'); run = makeRun('normal', randomSeed()); startStage(); });
click('contB', () => { audio.play('ok'); resume(store.get('save', {})); });
click('dailyB', () => {
  audio.play('ok'); const d = today(), done = store.get('daily', null), ds = store.get('save.daily', null);
  if (done?.date === d) return showEnd(done); // 遊び終えた日は結果を見せる（シェアし直せる）
  if (ds?.date === d) return resume(ds);
  run = makeRun('daily', dailySeed(d), { date: d }); startStage();
});
click('dareB', () => { audio.play('ok'); const dv = store.get('save.dare', null); if (dv?.seed === dare.seed) return resume(dv); run = makeRun('dare', dare.seed, { dare }); startStage(); });
click('helpB', () => { audio.play('cur'); show('help'); $('help').scrollTop = 0; }); click('helpB2', () => { audio.play('cur'); show('help'); $('help').scrollTop = 0; }); click('helpX', () => { audio.play('back'); show('help', false); });
click('pauseB', () => { if (/fight|wind|intro/.test(state)) pause(true); }); click('resumeB', () => pause(false)); click('quitB', () => { saveNow(); title(); }); click('homeB', title);
for (const [id, k] of [['bgmB', 'bgm'], ['seB', 'se']]) click(id, () => { audio.toggle(k); store.set('opt', { bgm: audio.bgmOn, se: audio.seOn }); pause(true); });
click('netX', () => { audio.play('back'); show('upA'); show('upB', false); });
click('retryB', () => { audio.play('ok'); const r = endRes; if (!r.clear) { run.continued++; run.eyes = []; } else run = r.mode === 'dare' ? makeRun('dare', r.seed, { dare: r.dare }) : makeRun('normal', randomSeed()); startStage(); });
click('copyB', share);
document.addEventListener('visibilitychange', () => { if (!document.hidden) return; saveNow(); if (!paused && /fight|wind|intro/.test(state)) pause(true); });
addEventListener('pagehide', saveNow);

/* ───────── 起動 ───────── */
$('skillList').innerHTML = Object.entries(SKILLS).map(([n, s]) => `<div>${eyeHTML(+n)}<p><b>${s.name}</b>${s.desc}</p></div>`).join('');
$('roleList').innerHTML = [['1,1,1', 'pinzoro'], ['5,5,5', 'zoro'], ['4,5,6', 'shigoro'], ['1,2,3', 'hifumi'], ['2,2,6', 'pair']].map(([e, k]) => `<div><span>${e.split(',').map((n) => eyeHTML(+n)).join('')}</span><p><b>${ROLES[k].name}</b>${ROLES[k].desc}</p></div>`).join('');
try {
  view = new View($('cv'), reduce); title(); document.fonts?.load('20px Dela').catch(() => {}); $('loading').hidden = true; $('startB').disabled = false; requestAnimationFrame(loop);
  if (location.hash === '#debug') window.__game = { get state() { return state; }, get sim() { return sim; }, get run() { return run; }, set run(r) { run = r; }, startStage, upgrade, finish, frame, view, audio, tap, reel: () => reel, title, showEnd, get endRes() { return endRes; }, shareText: () => shareText(endRes) };
} catch (err) { $('loading').textContent = 'この端末では3D表示（WebGL）を使えませんでした。ブラウザを新しくするか、別のブラウザで開いてください。'; console.error(err); }
