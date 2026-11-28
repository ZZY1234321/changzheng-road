/** 文本格式化：资源增减、百分比、难度缩放后的显示值。 */
import { RES_KEYS, RES_META } from '../core/config';
import { scaleFx } from '../core/resources';
import type { Difficulty, Res, ResFx } from '../core/types';

export function signed(n: number): string {
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}

/** 按难度缩放后展示，保证界面上的数字就是实际会发生的数字 */
export function fxText(fx: ResFx | undefined, diff: Difficulty, joiner = '，'): string {
  if (!fx) return '';
  const scaled = scaleFx(fx, diff);
  const parts: string[] = [];
  for (const k of RES_KEYS) {
    const v = scaled[k];
    if (v === undefined || v === 0) continue;
    parts.push(`${RES_META[k].label} ${signed(v)}`);
  }
  return parts.join(joiner);
}

/** 战斗行动的费用：cost 里存的是消耗量，全部按负数显示 */
export function costText(cost: ResFx | undefined, diff: Difficulty, joiner = '，'): string {
  if (!cost) return '';
  const neg: ResFx = {};
  for (const k of RES_KEYS) {
    const v = cost[k];
    if (v !== undefined && v !== 0) neg[k] = -v;
  }
  return fxText(neg, diff, joiner);
}

export function hasGain(fx: ResFx | undefined): boolean {
  if (!fx) return false;
  return RES_KEYS.some((k) => (fx[k] ?? 0) > 0);
}

export function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function resLine(res: Res): string {
  return RES_KEYS.map((k) => `${RES_META[k].label} ${res[k]}`).join('　');
}

export function starText(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
}
