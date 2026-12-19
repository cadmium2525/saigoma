/*
 * 賽独楽：今日の賽・挑戦状・結果のシェア。文字と数字だけを扱う（画面には触らない）。
 */
import { STAGES, seeded } from './sim.js';

export const HOME = location.origin + location.pathname;   // ? や # を除いたゲームの場所
const TAG = '#賽独楽';
const DIE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const KANJI = ['', '一', '二', '三', '四', '五', '六', '七', '八'];
export const kanjiN = (n) => KANJI[n] || n;
export const fmt = (s) => `${Math.floor(s / 60)}分${String(Math.floor(s % 60)).padStart(2, '0')}秒`;

/* ───────── 今日の賽 ───────── */
/** 日本時間の日付（今日の賽は日本時間の 0 時に切りかわる） */
export const today = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
export const dayLabel = (d) => `${+d.slice(5, 7)}月${+d.slice(8, 10)}日`;
export const dailySeed = (d) => Math.floor(seeded('daily', d)() * 2 ** 32);
export const randomSeed = () => Math.floor(Math.random() * 2 ** 32);

/** 勝ったときに残っていた回転 → 1〜6 の目（その戦いの出来） */
export const grade = (frac) => (frac >= 0.85 ? 6 : frac >= 0.7 ? 5 : frac >= 0.55 ? 4 : frac >= 0.4 ? 3 : frac >= 0.25 ? 2 : 1);

/* ───────── 挑戦状 ───────── */
/** ?c=種(36進).時間(秒).再挑戦.目の並び  例：?c=1x9k3a.192.0.65436621 */
export const dareLink = (res) => `${HOME}?c=${res.seed.toString(36)}.${Math.floor(res.time)}.${res.continued}.${res.grades.join('')}`;
export function readDare(search = location.search) {
  const m = /[?&]c=([0-9a-z]{1,7})\.(\d{1,6})\.(\d{1,4})\.([1-6]{0,8})(?:&|$)/i.exec(search); if (!m) return null;
  const seed = parseInt(m[1], 36); if (!(seed < 2 ** 32)) return null;
  return { seed, time: +m[2], continued: +m[3], grades: [...m[4]].map(Number) };
}
/** 挑戦状との勝ち負け：先の戦いまで進んだほうが勝ち。どちらも全クリアなら速いほうが勝ち */
export function versus(me, them) {
  const a = me.grades.length, b = them.grades.length;
  if (a !== b) return a > b ? 1 : -1;
  if (a < STAGES.length) return 0;
  return Math.sign(Math.floor(them.time) - Math.floor(me.time));
}
/** 挑戦状の記録を1行で */
export const dareSummary = (d) => (d.grades.length === STAGES.length ? `${fmt(d.time)}／${d.continued ? `再挑戦${d.continued}回` : '再挑戦なし'}` : `第${kanjiN(d.grades.length + 1)}戦で止まった`);

/* ───────── シェアする文 ───────── */
export function shareText(res) {
  const row = res.grades.map((g) => DIE[g]).join('') + (res.clear ? '' : '✖');
  const sum = res.clear ? `${fmt(res.time)}／${res.continued ? `再挑戦${res.continued}回` : '再挑戦なし'}／役${res.roles}回` : `第${kanjiN(res.stage + 1)}戦「${STAGES[res.stage].title}」で止まった`;
  if (res.mode === 'daily') return [`賽独楽 今日の賽 ${dayLabel(res.date)}`, row, sum, `${TAG} ${HOME}`].join('\n');
  const v = res.dare ? versus(res, res.dare) : null;
  const head = res.seed == null ? '賽独楽' : v == null ? '賽独楽 挑戦状' : v > 0 ? '賽独楽 挑戦状に勝った！' : v < 0 ? '賽独楽 挑戦状に負けた' : '賽独楽 挑戦状 引き分け';
  return [head, row, sum, res.seed == null ? HOME : `この賽で勝てる？ ${dareLink(res)}`, TAG].join('\n');
}
