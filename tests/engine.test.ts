import { describe, expect, it } from 'vitest';
import {
  chooseOption,
  createGame,
  levelOf,
  nextLevel,
  resolveBattleAction,
  setComp,
  setFormation,
} from '../src/core/engine';
import { RES_META } from '../src/core/config';
import { LEVELS } from '../src/data';
import type { GameState } from '../src/core/types';

function invariants(s: GameState): void {
  expect(s.level).toBeGreaterThanOrEqual(1);
  expect(s.level).toBeLessThanOrEqual(LEVELS.length);
  expect(s.scene).toBeGreaterThanOrEqual(0);
  expect(s.scene).toBeLessThanOrEqual(levelOf(s).scenes.length);
  expect(s.res.troops).toBeGreaterThanOrEqual(0);
  expect(s.res.troops).toBeLessThanOrEqual(RES_META.troops.max);
  for (const k of ['morale', 'stamina', 'food', 'ammo'] as const) {
    expect(s.res[k]).toBeGreaterThanOrEqual(0);
    expect(s.res[k]).toBeLessThanOrEqual(100);
    expect(Number.isInteger(s.res[k])).toBe(true);
  }
  for (const v of s.stars) {
    if (v !== null) expect(v).toBeGreaterThanOrEqual(1);
    if (v !== null) expect(v).toBeLessThanOrEqual(3);
  }
}

describe('开局', () => {
  it('从第一关第一幕开始', () => {
    const s = createGame('normal', 123);
    expect(s.level).toBe(1);
    expect(s.scene).toBe(0);
    expect(s.phase).toBe('scene');
    expect(s.stars).toHaveLength(LEVELS.length);
    expect(s.ratios).toHaveLength(LEVELS.length);
    invariants(s);
  });

  it('种子决定随机序列：同种子同结果', () => {
    const a = createGame('normal', 999);
    const b = createGame('normal', 999);
    expect(a.rng).toBe(b.rng);
    expect(a.seed).toBe(999);
  });
});

describe('决策', () => {
  it('选完之后进入事件卡', () => {
    const s0 = createGame('normal', 1);
    const s1 = chooseOption(s0, 0);
    expect(s1.scene).toBe(1);
    expect(s1.phase).toBe('event');
    expect(s1.pendingEvent).toBe(levelOf(s0).event);
    invariants(s1);
  });

  it('事件只触发一次，处理完回到正文', () => {
    const s1 = chooseOption(createGame('normal', 1), 0);
    const s2 = chooseOption(s1, 0);
    expect(s2.phase).toBe('scene');
    expect(s2.pendingEvent).toBeNull();
    expect(s2.scene).toBe(1);
    expect(s2.eventsSeen).toHaveLength(1);
    invariants(s2);
  });

  it('带战斗的选项进入战斗', () => {
    // 第 1 关第二幕：第一项是夜袭
    let s = createGame('normal', 1);
    s = chooseOption(s, 0); // -> event
    s = chooseOption(s, 0); // -> scene 1
    const before = s.res.troops;
    s = chooseOption(s, 0);
    expect(s.phase).toBe('battle');
    expect(s.battle).not.toBeNull();
    expect(s.battle!.troops0).toBeGreaterThan(0);
    expect(s.battles).toBe(1);
    expect(s.res.troops).toBeLessThanOrEqual(before);
    invariants(s);
  });

  it('相位不对时选择被忽略', () => {
    const s = createGame('normal', 1);
    const battle = { ...s, phase: 'battle' as const };
    expect(chooseOption(battle, 0)).toBe(battle);
  });
});

describe('战斗与过渡', () => {
  it('打完进入结算，结算后进入下一关', () => {
    let s = createGame('normal', 1);
    s = chooseOption(s, 0);
    s = chooseOption(s, 0);
    s = chooseOption(s, 0); // 夜袭 -> 战斗
    let guard = 0;
    while (s.phase === 'battle' && guard++ < 60) {
      s = resolveBattleAction(s, s.res.ammo >= 8 ? 'assault' : 'hold');
      invariants(s);
    }
    expect(s.phase).toBe('scene');
    expect(s.scene).toBe(2);

    const s3 = chooseOption(s, 2); // 第三幕最后一个选项，无战斗
    expect(s3.phase).toBe('result');
    expect(s3.stars[0]).toBeGreaterThanOrEqual(1);

    const s4 = nextLevel(s3);
    expect(s4.level).toBe(2);
    expect(s4.scene).toBe(0);
    expect(s4.phase).toBe('scene');
    expect(s4.startTroops).toBe(s4.res.troops);
    expect(s4.battles).toBe(0);
    expect(s4.escortHp).toBe(100);
    invariants(s4);
  });

  it('退出战斗会记一次撤退并扣士气', () => {
    let s = createGame('normal', 1);
    s = chooseOption(s, 0);
    s = chooseOption(s, 0);
    s = chooseOption(s, 0);
    const morale = s.res.morale;
    s = resolveBattleAction(s, 'retreat');
    expect(s.retreats).toBe(1);
    expect(s.res.morale).toBeLessThan(morale);
  });
});

describe('编成与阵型', () => {
  it('阵型切换会记录使用过的阵型', () => {
    let s = createGame('normal', 1);
    s = setFormation(s, 'wedge');
    s = setFormation(s, 'square');
    expect(s.usedFormations).toEqual(expect.arrayContaining(['wedge', 'echelon', 'square']));
  });

  it('编成不合规时拒绝，合规时夹紧取值', () => {
    const s = createGame('normal', 1);
    expect(setComp(s, { front: 50, rear: 40 })).toBe(s);
    const ok = setComp(s, { front: 41, rear: 9 });
    expect(ok.comp).toEqual({ front: 41, rear: 10 });
  });
});

describe('完整流程', () => {
  it('一路选第一个选项也能通关', () => {
    let s = createGame('normal', 20261128);
    let guard = 0;
    while (s.phase !== 'ending' && guard++ < 800) {
      invariants(s);
      if (s.phase === 'scene') s = chooseOption(s, 0);
      else if (s.phase === 'event') s = chooseOption(s, 0);
      else if (s.phase === 'battle') s = resolveBattleAction(s, s.res.ammo >= 8 ? 'assault' : 'hold');
      else if (s.phase === 'result') s = nextLevel(s);
    }
    expect(s.phase).toBe('ending');
    expect(s.stars.filter((v) => v !== null)).toHaveLength(LEVELS.length);
    expect(s.eventsSeen).toHaveLength(8);
    invariants(s);
  });

  it('同一存档重放结果一致', () => {
    const a = createGame('normal', 4242);
    const b = createGame('normal', 4242);
    expect(JSON.stringify(chooseOption(a, 1))).toBe(JSON.stringify(chooseOption(b, 1)));
  });
});
