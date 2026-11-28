/** 简化回合制战斗：纯函数，输入旧状态输出新状态，便于回放与测试。 */
import { BATTLE_ACTIONS, COMP_BASE, DIFFICULTY, FORMATIONS, TERRAIN } from './config';
import { clampRes, canAfford, payCost } from './resources';
import { jitter } from './rng';
import type {
  BattleActionId,
  BattleCfg,
  BattleState,
  Composition,
  Difficulty,
  FormationId,
  Res,
  TerrainId,
} from './types';

export interface BattleCtx {
  diff: Difficulty;
  level: number;
  formation: FormationId;
  comp: Composition;
}

export const MAX_ROUNDS = 15;

/** 地形防御的实际减伤系数：地形差越大，防守越占便宜 */
export function terrainDef(terrain: TerrainId): number {
  return 1 + (TERRAIN[terrain].def - 1) * 0.6;
}

/** 编成加成：前卫多则攻击强，后卫多则伤亡少 */
export function compMods(comp: Composition): { atk: number; def: number } {
  return {
    atk: 1 + (comp.front - COMP_BASE.front) * 0.01,
    def: 1 - (comp.rear - COMP_BASE.rear) * 0.012,
  };
}

/** 阵型加成（含地形联动） */
export function formationMods(f: FormationId, terrain: TerrainId): { atk: number; def: number } {
  const fm = FORMATIONS[f];
  let atk = fm.atk;
  let def = fm.def;
  if (fm.terrainBonus && fm.terrainBonus.terrains.includes(terrain)) {
    if (fm.terrainBonus.atk) atk *= fm.terrainBonus.atk;
    if (fm.terrainBonus.def) def *= fm.terrainBonus.def;
  }
  return { atk, def };
}

export function startBattle(cfg: BattleCfg, ctx: BattleCtx, mod: { enemy: number }): BattleState {
  const scale = (1 + mod.enemy / 100) * DIFFICULTY[ctx.diff].enemy;
  const troops0 = Math.max(12, Math.round(cfg.troops * scale));
  return {
    name: cfg.name,
    terrain: cfg.terrain,
    troops0,
    troops: troops0,
    round: 1,
    pressure: Math.min(1.35, 0.8 + 0.1 * ctx.level),
    holdRounds: cfg.holdRounds ?? 0,
    over: false,
    result: '',
    log: [`遭遇${cfg.name}（${TERRAIN[cfg.terrain].label}，兵力 ${troops0}）。`],
  };
}

export function playerPower(res: Res, battle: BattleState, ctx: BattleCtx): number {
  const fm = formationMods(ctx.formation, battle.terrain);
  const cm = compMods(ctx.comp);
  const strain = (res.stamina < 20 ? 0.85 : 1) * (res.morale < 30 ? 0.8 : 1);
  return (
    res.troops *
    0.25 *
    (0.75 + res.morale / 200) *
    TERRAIN[battle.terrain].atk *
    (1 + 0.02 * battle.round) *
    strain *
    fm.atk *
    cm.atk
  );
}

export function enemyPower(battle: BattleState): number {
  return battle.troops * 0.5 + battle.troops0 * 0.5;
}

export interface RoundResult {
  battle: BattleState;
  res: Res;
  rng: number;
  lines: string[];
}

/** 结算一个战斗回合 */
export function resolveRound(
  battle: BattleState,
  res: Res,
  actionId: BattleActionId,
  ctx: BattleCtx,
  rng: number,
): RoundResult {
  const action = BATTLE_ACTIONS[actionId];
  const lines: string[] = [];
  if (battle.over) return { battle, res, rng, lines };

  if (!canAfford(res, action.cost)) {
    return { battle, res, rng, lines: ['弹药或体力不足，无法执行该行动。'] };
  }

  const fm = formationMods(ctx.formation, battle.terrain);
  const cm = compMods(ctx.comp);
  const round = battle.round;

  const [j1, s1] = jitter(rng, 1, 0.08);
  let dmg = 0;
  if (actionId !== 'retreat') {
    dmg = Math.round(playerPower(res, battle, ctx) * action.dmg * j1);
    dmg = Math.max(0, Math.min(battle.troops, dmg));
  }

  const [j2, s2] = jitter(s1, 1, 0.1);
  const eDmg = Math.max(
    1,
    Math.round(
      enemyPower(battle) *
        0.1 *
        terrainDef(battle.terrain) *
        battle.pressure *
        (1 + 0.03 * round) *
        action.incoming *
        fm.def *
        cm.def *
        j2,
    ),
  );

  const nextRes = payCost(res, action.cost);
  nextRes.troops = Math.max(0, nextRes.troops - eDmg);

  const enemyLeft = Math.max(0, battle.troops - dmg);
  const next: BattleState = {
    ...battle,
    troops: enemyLeft,
    round: round + 1,
    log: [...battle.log],
  };

  if (actionId === 'retreat') {
    lines.push(`第 ${round} 回合，撤退：脱离战斗，敌军追击中。`);
  } else if (dmg > 0) {
    lines.push(`第 ${round} 回合，${action.label}：歼敌 ${dmg} 人。`);
  } else {
    lines.push(`第 ${round} 回合，${action.label}：未能突破敌人阵地。`);
  }
  lines.push(`敌军反击，我军伤亡 ${eDmg} 人。`);

  next.log.push(...lines);

  // 结束判定
  if (actionId === 'retreat') {
    next.over = true;
    next.result = 'retreat';
  } else if (next.holdRounds > 0 && round >= next.holdRounds) {
    next.over = true;
    next.result = 'hold';
    next.log.push('阻击任务完成，主力已经过去。');
  } else if (enemyLeft <= 0) {
    next.over = true;
    next.result = 'win';
    next.log.push(`全歼${battle.name}。`);
  } else if (nextRes.troops <= 8) {
    next.over = true;
    next.result = 'rout';
    next.log.push('部队打散了，只能边撤边收拢。');
  } else if (round >= MAX_ROUNDS && next.holdRounds === 0) {
    next.over = true;
    next.result = 'win';
    next.log.push('敌军攻势衰竭，退出战斗。');
  } else if (next.holdRounds > 0 && round >= Math.max(MAX_ROUNDS, next.holdRounds + 2)) {
    next.over = true;
    next.result = 'hold';
  }

  return { battle: next, res: clampRes(nextRes), rng: s2, lines };
}

/** 战斗结果对资源的额外影响（逃跑会掉士气和兵力） */
export function battleAftermath(battle: BattleState): {
  fx: { morale: number; troops: number };
  text: string;
} {
  switch (battle.result) {
    case 'retreat':
      return { fx: { morale: -12, troops: -6 }, text: '撤退途中丢掉了部分辎重，士气受挫。' };
    case 'rout':
      return { fx: { morale: -15, troops: -4 }, text: '部队被打散，收拢时损失了不少人。' };
    case 'hold':
      return { fx: { morale: 4, troops: 0 }, text: '阻击成功，主力安全渡河。' };
    case 'win':
      return { fx: { morale: 3, troops: 0 }, text: '战斗获胜，部队士气上升。' };
    default:
      return { fx: { morale: 0, troops: 0 }, text: '' };
  }
}

/** 战斗胜负的星级贡献（供结算界面显示） */
export function battleScore(battle: BattleState): number {
  if (battle.result === 'win' || battle.result === 'hold') return 3;
  if (battle.result === 'retreat') return 1;
  return 0;
}

export function enemyRemainPct(battle: BattleState): number {
  if (battle.troops0 <= 0) return 0;
  return Math.round((battle.troops / battle.troops0) * 100);
}
