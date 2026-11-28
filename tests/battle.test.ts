import { describe, expect, it } from 'vitest';
import {
  MAX_ROUNDS,
  battleAftermath,
  battleScore,
  compMods,
  enemyRemainPct,
  enemyPower,
  formationMods,
  playerPower,
  resolveRound,
  startBattle,
  terrainDef,
  type BattleCtx,
} from '../src/core/battle';
import { INITIAL_RES } from '../src/core/config';
import type { BattleState, Res } from '../src/core/types';

const ctx: BattleCtx = { diff: 'normal', level: 1, formation: 'echelon', comp: { front: 30, rear: 20 } };

function makeBattle(troops = 40, terrain: BattleState['terrain'] = 'hill', holdRounds = 0): BattleState {
  return startBattle({ name: '测试敌军', troops, terrain, holdRounds }, ctx, { enemy: 0 });
}

function res(over: Partial<Res> = {}): Res {
  return { ...INITIAL_RES, ...over };
}

describe('地形与阵型', () => {
  it('隘口和河流的守方减伤最强，平原最低', () => {
    expect(terrainDef('pass')).toBeGreaterThan(terrainDef('river'));
    expect(terrainDef('river')).toBeGreaterThan(terrainDef('hill'));
    expect(terrainDef('plain')).toBeCloseTo(1);
  });

  it('锋矢攻强守弱，方圆守强攻弱', () => {
    expect(formationMods('wedge', 'plain').atk).toBeGreaterThan(formationMods('echelon', 'plain').atk);
    expect(formationMods('square', 'plain').atk).toBeLessThan(formationMods('echelon', 'plain').atk);
    expect(formationMods('square', 'plain').def).toBeLessThan(formationMods('wedge', 'plain').def);
  });

  it('雁行在山地、隘口有额外减伤', () => {
    expect(formationMods('echelon', 'pass').def).toBeLessThan(formationMods('echelon', 'plain').def);
    expect(formationMods('wedge', 'pass').def).toBe(formationMods('wedge', 'plain').def);
  });

  it('编成调整攻防：前卫多攻强，后卫多伤亡小', () => {
    const attack = compMods({ front: 45, rear: 10 });
    const defend = compMods({ front: 20, rear: 35 });
    expect(attack.atk).toBeGreaterThan(defend.atk);
    expect(attack.def).toBeGreaterThan(defend.def);
  });
});

describe('战力计算', () => {
  it('兵力越多战力越强', () => {
    const b = makeBattle();
    expect(playerPower(res({ troops: 100 }), b, ctx)).toBeGreaterThan(
      playerPower(res({ troops: 50 }), b, ctx),
    );
  });

  it('士气与体力过低会削弱战力', () => {
    const b = makeBattle();
    const strong = playerPower(res({ morale: 80, stamina: 80 }), b, ctx);
    const tired = playerPower(res({ morale: 80, stamina: 10 }), b, ctx);
    const shaky = playerPower(res({ morale: 20, stamina: 80 }), b, ctx);
    expect(tired).toBeLessThan(strong);
    expect(shaky).toBeLessThan(strong);
  });

  it('敌军战力包含初始规模，打残之后反击变弱', () => {
    const b = makeBattle(60);
    const full = enemyPower(b);
    const hurt = enemyPower({ ...b, troops: 10 });
    expect(hurt).toBeLessThan(full);
  });
});

describe('回合结算', () => {
  it('强攻造成伤害并消耗弹药', () => {
    const b = makeBattle();
    const out = resolveRound(b, res({ ammo: 40 }), 'assault', ctx, 12345);
    expect(out.battle.troops).toBeLessThan(b.troops);
    expect(out.res.ammo).toBe(32);
    expect(out.lines.length).toBeGreaterThan(0);
  });

  it('稳守伤害更低，但自己挨的也少', () => {
    const assault = resolveRound(makeBattle(), res(), 'assault', ctx, 7);
    const hold = resolveRound(makeBattle(), res(), 'hold', ctx, 7);
    const assaultLoss = INITIAL_RES.troops - assault.res.troops;
    const holdLoss = INITIAL_RES.troops - hold.res.troops;
    expect(hold.battle.troops).toBeGreaterThan(assault.battle.troops);
    expect(holdLoss).toBeLessThan(assaultLoss);
  });

  it('弹药不足时无法强攻，状态不变', () => {
    const b = makeBattle();
    const out = resolveRound(b, res({ ammo: 2 }), 'assault', ctx, 1);
    expect(out.battle.troops).toBe(b.troops);
    expect(out.res.ammo).toBe(2);
    expect(out.lines[0]).toContain('不足');
  });

  it('撤退立即结束战斗', () => {
    const out = resolveRound(makeBattle(), res(), 'retreat', ctx, 3);
    expect(out.battle.over).toBe(true);
    expect(out.battle.result).toBe('retreat');
  });

  it('歼灭敌军即获胜', () => {
    const b = { ...makeBattle(10), troops: 3 };
    const out = resolveRound(b, res({ troops: 100 }), 'assault', ctx, 9);
    expect(out.battle.over).toBe(true);
    expect(out.battle.result).toBe('win');
  });

  it('兵力打光会溃散', () => {
    const b = makeBattle(80);
    const out = resolveRound(b, res({ troops: 9, morale: 25 }), 'hold', ctx, 11);
    expect(out.battle.over).toBe(true);
    expect(out.battle.result).toBe('rout');
  });

  it('阻击任务坚持到指定回合即完成', () => {
    let b = startBattle({ name: '阻击敌军', troops: 30, terrain: 'hill', holdRounds: 2 }, ctx, { enemy: 0 });
    let r = res({ troops: 100 });
    let rng = 42;
    for (let i = 0; i < 2; i++) {
      const out = resolveRound(b, r, 'hold', ctx, rng);
      b = out.battle;
      r = out.res;
      rng = out.rng;
    }
    expect(b.over).toBe(true);
    expect(b.result).toBe('hold');
  });

  it('回合上限内不会无限打下去', () => {
    let b = makeBattle(9999);
    let r = res({ troops: 120, morale: 100 });
    let rng = 5;
    for (let i = 0; i < MAX_ROUNDS + 3 && !b.over; i++) {
      const out = resolveRound(b, r, 'hold', ctx, rng);
      b = out.battle;
      r = out.res;
      rng = out.rng;
    }
    expect(b.over).toBe(true);
  });

  it('任何回合都不会出现 NaN', () => {
    const out = resolveRound(makeBattle(), res({ morale: 0, stamina: 0, ammo: 0 }), 'hold', ctx, 8);
    expect(Number.isFinite(out.res.troops)).toBe(true);
    expect(Number.isFinite(out.res.morale)).toBe(true);
    expect(Number.isFinite(out.battle.troops)).toBe(true);
  });
});

describe('敌军规模', () => {
  it('艰难难度的敌军更多，从容难度更少', () => {
    const cfg = { name: '敌军', troops: 50, terrain: 'plain' as const };
    const easy = startBattle(cfg, { ...ctx, diff: 'easy' }, { enemy: 0 });
    const hard = startBattle(cfg, { ...ctx, diff: 'hard' }, { enemy: 0 });
    expect(easy.troops0).toBeLessThan(hard.troops0);
  });

  it('前面的决策会改变敌军规模', () => {
    const cfg = { name: '敌军', troops: 50, terrain: 'plain' as const };
    const normal = startBattle(cfg, ctx, { enemy: 0 });
    const reduced = startBattle(cfg, ctx, { enemy: -40 });
    expect(reduced.troops0).toBeLessThan(normal.troops0);
  });
});

describe('战后结算与展示', () => {
  const b0 = () => makeBattle(40, 'plain');
  const withResult = (r: BattleState['result']) => ({ ...b0(), result: r });

  it('不同结果的资源影响与文案', () => {
    expect(battleAftermath(withResult('retreat')).fx).toEqual({ morale: -12, troops: -6 });
    expect(battleAftermath(withResult('rout')).fx.troops).toBeLessThan(0);
    expect(battleAftermath(withResult('hold')).fx.morale).toBeGreaterThan(0);
    expect(battleAftermath(withResult('win')).text).toContain('获胜');
    expect(battleAftermath({ ...b0(), result: '' }).text).toBe('');
  });

  it('胜负换算成星级：打赢或完成阻击三星，撤退一星，溃散零星', () => {
    expect(battleScore(withResult('win'))).toBe(3);
    expect(battleScore(withResult('hold'))).toBe(3);
    expect(battleScore(withResult('retreat'))).toBe(1);
    expect(battleScore(withResult('rout'))).toBe(0);
  });

  it('敌军剩余比例按初始兵力算，除零安全', () => {
    expect(enemyRemainPct({ ...b0(), troops: 20, troops0: 40 })).toBe(50);
    expect(enemyRemainPct({ ...b0(), troops: 0, troops0: 40 })).toBe(0);
    expect(enemyRemainPct({ ...b0(), troops: 5, troops0: 0 })).toBe(0);
  });

  it('敌军规模不会小于下限', () => {
    const b = startBattle({ name: '小股民团', troops: 1, terrain: 'plain' }, ctx, { enemy: -100 });
    expect(b.troops0).toBeGreaterThanOrEqual(12);
  });
});
