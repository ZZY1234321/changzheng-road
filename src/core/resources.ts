/** 资源增减、上下限与难度缩放。全部是纯函数，方便单元测试。 */
import { DIFFICULTY, RES_KEYS, RES_META } from './config';
import type { Difficulty, Res, ResFx } from './types';

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function clampRes(res: Res): Res {
  const out = { ...res };
  for (const k of RES_KEYS) {
    const max = k === 'troops' ? RES_META.troops.max : 100;
    out[k] = Math.round(clamp(out[k], 0, max));
  }
  return out;
}

/** 按难度缩放影响：花掉的更多、得到的更少 */
export function scaleFx(fx: ResFx, diff: Difficulty): ResFx {
  const d = DIFFICULTY[diff];
  const out: ResFx = {};
  for (const k of RES_KEYS) {
    const v = fx[k];
    if (v === undefined) continue;
    out[k] = Math.round(v < 0 ? v * d.cost : v * d.gain);
  }
  return out;
}

export function applyFx(res: Res, fx: ResFx | undefined, diff: Difficulty): Res {
  if (!fx) return { ...res };
  const scaled = scaleFx(fx, diff);
  const out = { ...res };
  for (const k of RES_KEYS) {
    const v = scaled[k];
    if (v !== undefined) out[k] += v;
  }
  return clampRes(out);
}

/** 断粮惩罚：每经过一幕，缺粮就掉士气与兵力 */
export function applyStarvation(res: Res): Res {
  if (res.food > 0) return res;
  return clampRes({ ...res, morale: res.morale - 6, troops: res.troops - 3 });
}

export function canAfford(res: Res, cost: ResFx): boolean {
  return RES_KEYS.every((k) => (res[k] ?? 0) >= (cost[k] ?? 0));
}

export function payCost(res: Res, cost: ResFx): Res {
  const out = { ...res };
  for (const k of RES_KEYS) out[k] -= cost[k] ?? 0;
  return clampRes(out);
}

/** 从 A 到 B 的变化量，用于结算界面的“本关增减” */
export function diffRes(before: Res, after: Res): ResFx {
  const out: ResFx = {};
  for (const k of RES_KEYS) {
    const d = after[k] - before[k];
    if (d !== 0) out[k] = d;
  }
  return out;
}

export function resSum(res: Res): number {
  return RES_KEYS.reduce((n, k) => n + res[k], 0);
}
