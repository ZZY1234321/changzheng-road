import { describe, expect, it } from 'vitest';
import { jitter, rand, randInt, seedFromNow } from '../src/core/rng';

describe('可复现随机', () => {
  it('同一种子产生同一序列', () => {
    const a = rand(12345);
    const b = rand(12345);
    expect(a).toEqual(b);
    expect(a[1]).not.toBe(12345);
  });

  it('输出落在 [0,1) 且状态不断推进', () => {
    let st = 7;
    const seen = new Set<number>();
    for (let i = 0; i < 50; i++) {
      const [v, next] = rand(st);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      seen.add(v);
      st = next;
    }
    expect(seen.size).toBeGreaterThan(45);
  });

  it('整数随机取到闭区间的两端', () => {
    let st = 1;
    const got = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const [v, next] = randInt(st, 3, 5);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(5);
      got.add(v);
      st = next;
    }
    expect([...got].sort()).toEqual([3, 4, 5]);
  });

  it('抖动不超过给定幅度', () => {
    let st = 99;
    for (let i = 0; i < 100; i++) {
      const [v, next] = jitter(st, 100, 0.1);
      expect(v).toBeGreaterThanOrEqual(90);
      expect(v).toBeLessThanOrEqual(110);
      st = next;
    }
  });

  it('种子来自时间，是 32 位无符号整数', () => {
    const s = seedFromNow();
    expect(Number.isInteger(s)).toBe(true);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(0xffffffff);
  });
});
