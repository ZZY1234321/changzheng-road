import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/engine';
import {
  endingTier,
  levelScore,
  maxStars,
  saveRatio,
  satisfiedAchievements,
  totalStars,
} from '../src/core/scoring';
import { LEVELS } from '../src/data';
import type { GameState } from '../src/core/types';

function state(over: Partial<GameState> = {}): GameState {
  const base = createGame('normal', 1);
  return { ...base, ...over, res: { ...base.res, ...(over.res ?? {}) } };
}

const level = LEVELS[0]!;

describe('保存率与星级', () => {
  it('九成以上三星，七成五以上两星，其余一星', () => {
    expect(
      levelScore(
        level,
        state({ startTroops: 100, res: { troops: 95, morale: 70, stamina: 80, food: 60, ammo: 40 } }),
      ).star,
    ).toBe(3);
    expect(
      levelScore(
        level,
        state({ startTroops: 100, res: { troops: 80, morale: 70, stamina: 80, food: 60, ammo: 40 } }),
      ).star,
    ).toBe(2);
    expect(
      levelScore(
        level,
        state({ startTroops: 100, res: { troops: 50, morale: 70, stamina: 80, food: 60, ammo: 40 } }),
      ).star,
    ).toBe(1);
  });

  it('士气涣散扣一星，但不会低于一星', () => {
    const s = state({ startTroops: 100, res: { troops: 95, morale: 20, stamina: 80, food: 60, ammo: 40 } });
    expect(levelScore(level, s).star).toBe(2);
    const bad = state({ startTroops: 100, res: { troops: 50, morale: 20, stamina: 80, food: 60, ammo: 40 } });
    expect(levelScore(level, bad).star).toBe(1);
  });

  it('保存率按进关兵力算', () => {
    expect(
      saveRatio(state({ startTroops: 80, res: { troops: 40, morale: 70, stamina: 80, food: 60, ammo: 40 } })),
    ).toBeCloseTo(0.5);
  });
});

describe('关卡目标扣分', () => {
  const deadline = { ...level, objective: { kind: 'deadline' as const, limit: 4, label: '限时' } };
  const escort = { ...level, objective: { kind: 'escort' as const, target: 60, label: '护送' } };
  const evade = { ...level, objective: { kind: 'evade' as const, target: 0, label: '避战' } };
  const strong = { troops: 95, morale: 70, stamina: 80, food: 60, ammo: 40 };

  it('超时扣星', () => {
    expect(levelScore(deadline, state({ startTroops: 100, res: strong, battleRoundsMax: 6 })).star).toBe(2);
    expect(levelScore(deadline, state({ startTroops: 100, res: strong, battleRoundsMax: 3 })).star).toBe(3);
  });

  it('护送目标受损扣星', () => {
    expect(levelScore(escort, state({ startTroops: 100, res: strong, escortHp: 40 })).star).toBe(2);
    expect(levelScore(escort, state({ startTroops: 100, res: strong, escortHp: 80 })).star).toBe(3);
  });

  it('超出避战要求扣星', () => {
    expect(levelScore(evade, state({ startTroops: 100, res: strong, battles: 2 })).star).toBe(2);
    expect(levelScore(evade, state({ startTroops: 100, res: strong, battles: 0 })).star).toBe(3);
  });

  it('扣分说明会写进 notes', () => {
    const sc = levelScore(escort, state({ startTroops: 100, res: strong, escortHp: 20 }));
    expect(sc.notes.join('')).toContain('护送');
  });
});

describe('总星数与结局', () => {
  it('总星数是各关之和', () => {
    const s = state({ stars: [3, 3, 2, 1, null, null, null, null] });
    expect(totalStars(s)).toBe(9);
    expect(maxStars(s)).toBe(24);
  });

  it('结局分三档', () => {
    expect(endingTier(23, 24, 80).tier).toBe(3);
    expect(endingTier(16, 24, 60).tier).toBe(2);
    expect(endingTier(6, 24, 12).tier).toBe(1);
  });

  it('星数高但兵力太少不算最好结局', () => {
    expect(endingTier(23, 24, 10).tier).toBe(2);
  });
});

describe('成就判定', () => {
  it('第一关通关就解锁“首战告捷”', () => {
    const s = state({ stars: [2, null, null, null, null, null, null, null] });
    expect(satisfiedAchievements(s)).toContain('first');
  });

  it('全程不撤退才给“寸土不让”', () => {
    const all = [2, 2, 2, 2, 2, 2, 2, 2];
    expect(satisfiedAchievements(state({ stars: all, retreats: 1 }))).not.toContain('noretreat');
    expect(satisfiedAchievements(state({ stars: all, retreats: 0 }))).toContain('noretreat');
  });

  it('三种阵型都用过才给“阵法娴熟”', () => {
    expect(satisfiedAchievements(state({ usedFormations: ['wedge', 'echelon'] }))).not.toContain('formation');
    expect(satisfiedAchievements(state({ usedFormations: ['wedge', 'echelon', 'square'] }))).toContain(
      'formation',
    );
  });

  it('九成五以上三星给“兵不血刃”', () => {
    const s = state({
      stars: [3, null, null, null, null, null, null, null],
      ratios: [0.96, null, null, null, null, null, null, null],
    });
    expect(satisfiedAchievements(s)).toContain('noscratch');
  });

  it('结局时的兵力成就', () => {
    const ending = {
      phase: 'ending' as const,
      res: { troops: 45, morale: 70, stamina: 60, food: 50, ammo: 30 },
    };
    expect(satisfiedAchievements(state(ending))).toContain('survivor');
  });
});
