/**
 * 自检 / 回归：不依赖 DOM，直接驱动纯逻辑跑一遍完整流程。
 * 既用于 ?selftest 页面自检，也被 tests/engine.test.ts 调用。
 */
import { BATTLE_ACTIONS } from './core/config';
import { chooseOption, createGame, levelOf, nextLevel, resolveBattleAction } from './core/engine';
import { canAfford } from './core/resources';
import { totalStars } from './core/scoring';
import type { BattleActionId, Difficulty, GameState, Option } from './core/types';

export type Policy = 'greedy' | 'smart';

export interface SelfTestResult {
  ok: boolean;
  level: number;
  phase: string;
  troops: number;
  morale: number;
  stars: string;
  total: number;
  steps: number;
  achv: number;
  wiki: number;
  trace: string[];
  events: number;
}

/** 选项打分：正收益加分，负收益按权重扣分，战斗按当前兵力谨慎程度扣分 */
function scoreOption(s: GameState, opt: Option): number {
  let score = 0;
  if (opt.fx) {
    for (const [k, v] of Object.entries(opt.fx)) {
      const val = v ?? 0;
      const weight = k === 'troops' ? 2.2 : k === 'morale' ? 1.0 : k === 'food' ? 0.9 : 0.6;
      score += val * weight;
    }
  }
  if (opt.battle) {
    const strength = s.res.troops * 0.6 + s.res.morale * 0.2 + s.res.stamina * 0.2;
    score -= Math.max(0, opt.battle.troops - strength * 0.45) * 1.4;
  }
  if (opt.escort) score += opt.escort * 0.8;
  if (opt.mod?.enemy) score -= opt.mod.enemy * 0.3;
  return score;
}

function pickSceneOption(s: GameState): number {
  const lv = levelOf(s);
  const scene = lv.scenes[s.scene];
  if (!scene) return 0;
  let best = 0;
  let bestScore = -Infinity;
  scene.opts.forEach((opt, i) => {
    const sc = scoreOption(s, opt);
    if (sc > bestScore) {
      bestScore = sc;
      best = i;
    }
  });
  return best;
}

function pickAction(s: GameState): BattleActionId {
  const b = s.battle;
  if (!b) return 'hold';
  const ratio = s.res.troops > 0 ? b.troops / s.res.troops : 99;
  if (s.res.troops <= 18) return 'retreat';
  if (canAfford(s.res, BATTLE_ACTIONS.assault!.cost) && ratio < 1.1) return 'assault';
  if (canAfford(s.res, BATTLE_ACTIONS.flank!.cost) && ratio >= 1.1) return 'flank';
  return 'hold';
}

export function play(state: GameState, policy: Policy = 'greedy', maxSteps = 800): GameState {
  let s = state;
  let guard = 0;
  while (s.phase !== 'ending' && guard < maxSteps) {
    guard += 1;
    if (s.phase === 'scene') {
      s = chooseOption(s, policy === 'smart' ? pickSceneOption(s) : 0);
    } else if (s.phase === 'event') {
      s = chooseOption(s, 0);
    } else if (s.phase === 'battle') {
      s = resolveBattleAction(s, policy === 'smart' ? pickAction(s) : s.res.ammo >= 8 ? 'assault' : 'hold');
    } else if (s.phase === 'result') {
      s = nextLevel(s);
    } else {
      break;
    }
  }
  return s;
}

export function selfTest(
  policy: Policy = 'greedy',
  seed = 20261128,
  diff: Difficulty = 'normal',
): SelfTestResult {
  const start = createGame(diff, seed);
  const s = play(start, policy);
  return {
    ok: s.phase === 'ending',
    level: s.level,
    phase: s.phase,
    troops: s.res.troops,
    morale: s.res.morale,
    stars: s.stars.map((v) => v ?? 0).join(','),
    total: totalStars(s),
    steps: s.steps,
    achv: s.achv.length,
    wiki: s.wiki.length,
    trace: s.stars.map((v, i) => `L${i + 1}:${v ?? 0}★ ${Math.round((s.ratios[i] ?? 0) * 100)}%`),
    events: s.eventsSeen.length,
  };
}
