import { describe, expect, it } from 'vitest';
import { DIFFICULTY, INITIAL_RES, RES_META } from '../src/core/config';
import {
  applyFx,
  applyStarvation,
  canAfford,
  clamp,
  clampRes,
  diffRes,
  payCost,
  scaleFx,
} from '../src/core/resources';

describe('资源边界', () => {
  it('不会超过上限，也不会掉成负数', () => {
    const high = clampRes({ troops: 999, morale: 999, stamina: 999, food: 999, ammo: 999 });
    expect(high.troops).toBe(RES_META.troops.max);
    expect(high.morale).toBe(100);

    const low = clampRes({ troops: -20, morale: -5, stamina: -1, food: -100, ammo: -3 });
    expect(Object.values(low).every((v) => v === 0)).toBe(true);
  });

  it('clamp 是闭区间', () => {
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(clamp(5, 0, 10)).toBe(5);
  });
});

describe('难度缩放', () => {
  it('从容难度花得少、得的多，艰难难度相反', () => {
    const fx = { food: -20, morale: 20 };
    expect(scaleFx(fx, 'easy')).toEqual({ food: -18, morale: 23 });
    expect(scaleFx(fx, 'normal')).toEqual({ food: -20, morale: 20 });
    expect(scaleFx(fx, 'hard')).toEqual({ food: -23, morale: 18 });
  });

  it('缩放后的数值都是整数', () => {
    const fx = { food: -7 };
    for (const d of Object.keys(DIFFICULTY)) {
      const v = scaleFx(fx, d as keyof typeof DIFFICULTY).food ?? 0;
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});

describe('applyFx', () => {
  it('只改动了指定的资源', () => {
    const out = applyFx({ ...INITIAL_RES }, { stamina: -10 }, 'normal');
    expect(out.stamina).toBe(INITIAL_RES.stamina - 10);
    expect(out.troops).toBe(INITIAL_RES.troops);
    expect(out.food).toBe(INITIAL_RES.food);
  });

  it('缺省参数时不改任何值', () => {
    expect(applyFx({ ...INITIAL_RES }, undefined, 'normal')).toEqual(INITIAL_RES);
  });
});

describe('断粮', () => {
  it('有粮不惩罚', () => {
    expect(applyStarvation({ ...INITIAL_RES, food: 1 })).toEqual({ ...INITIAL_RES, food: 1 });
  });

  it('断粮掉士气与兵力', () => {
    const out = applyStarvation({ ...INITIAL_RES, food: 0 });
    expect(out.morale).toBe(INITIAL_RES.morale - 6);
    expect(out.troops).toBe(INITIAL_RES.troops - 3);
  });
});

describe('支付与可用性', () => {
  it('够不够付账', () => {
    expect(canAfford(INITIAL_RES, { ammo: 8, stamina: 6 })).toBe(true);
    expect(canAfford({ ...INITIAL_RES, ammo: 4 }, { ammo: 8 })).toBe(false);
    expect(canAfford(INITIAL_RES, {})).toBe(true);
  });

  it('支付后不会为负', () => {
    const out = payCost({ ...INITIAL_RES, ammo: 2 }, { ammo: 8 });
    expect(out.ammo).toBe(0);
  });

  it('diffRes 只记录有变化的值', () => {
    const before = { ...INITIAL_RES };
    const after = { ...INITIAL_RES, morale: 60 };
    expect(diffRes(before, after)).toEqual({ morale: -10 });
  });
});
