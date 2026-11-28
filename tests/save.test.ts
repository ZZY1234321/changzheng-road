import { describe, expect, it } from 'vitest';
import { VERSION } from '../src/core/config';
import { createGame } from '../src/core/engine';
import { deserialize, isValidState, serialize, type Storage } from '../src/core/save';

describe('存档往返', () => {
  it('序列化后能原样读回来', () => {
    const s = createGame('hard', 777);
    const back = deserialize(serialize(s));
    expect(back).not.toBeNull();
    expect(back!.diff).toBe('hard');
    expect(back!.res).toEqual(s.res);
    expect(back!.seed).toBe(777);
    expect(back!.stars).toHaveLength(s.stars.length);
  });

  it('空存档与坏 JSON 都返回 null', () => {
    expect(deserialize(null)).toBeNull();
    expect(deserialize('')).toBeNull();
    expect(deserialize('{不是 json')).toBeNull();
    expect(deserialize('null')).toBeNull();
  });

  it('缺字段的对象会被判为无效', () => {
    expect(isValidState({ level: 1 })).toBe(false);
    expect(isValidState(null)).toBe(false);
    expect(isValidState('x')).toBe(false);
  });
});

describe('版本迁移', () => {
  it('旧版本存档补全字段后可用', () => {
    const legacy = {
      version: 3,
      seed: 1,
      rng: 2,
      diff: 'normal',
      level: 2,
      scene: 1,
      phase: 'scene',
      res: { troops: 88, morale: 60, stamina: 50, food: 40, ammo: 30 },
      startTroops: 90,
      turns: 1,
      battles: 1,
      retreats: 0,
      mod: { enemy: 0 },
      battle: null,
      pendingEvent: null,
      stars: [3, null, null, null, null, null, null, null],
      achv: ['first'],
      wiki: ['w1'],
      log: [],
      steps: 7,
    };
    const s = deserialize(JSON.stringify(legacy));
    expect(s).not.toBeNull();
    expect(s!.version).toBe(VERSION);
    expect(s!.formation).toBe('echelon');
    expect(s!.comp).toEqual({ front: 30, rear: 20 });
    expect(s!.usedFormations).toContain('echelon');
    expect(s!.ratios[0]).toBe(0.8);
    expect(s!.escortHp).toBe(100);
    expect(s!.wiki).toEqual(['w1']);
  });

  it('版本号缺失视为坏档', () => {
    expect(deserialize(JSON.stringify({ level: 1, res: {} }))).toBeNull();
  });
});

describe('存储适配', () => {
  it('可以在没有 localStorage 的环境下降级为内存存储', async () => {
    const { BrowserStorage } = await import('../src/core/save');
    const store = new BrowserStorage();
    store.set('k', 'v');
    expect(store.get('k')).toBe('v');
    store.remove('k');
    expect(store.get('k')).toBeNull();
  });

  it('接口形状可注入替换（便于测试）', () => {
    const mem = new Map<string, string>();
    const fake: Storage = {
      get: (k) => mem.get(k) ?? null,
      set: (k, v) => void mem.set(k, v),
      remove: (k) => void mem.delete(k),
    };
    fake.set('save', serialize(createGame('easy', 5)));
    const s = deserialize(fake.get('save'));
    expect(s!.diff).toBe('easy');
  });
});
