/** 星级评定、成就与结局评级。全部纯函数。 */
import { ACHIEVEMENTS } from './config';
import type { GameState, Level } from './types';

export interface LevelScore {
  star: number;
  ratio: number;
  notes: string[];
}

/** 本关保存率：结束时兵力 / 进关时兵力 */
export function saveRatio(s: GameState): number {
  if (s.startTroops <= 0) return 0;
  // 沿途扩红可能让兵力超过进关时的数量，显示与计分都按 100% 封顶
  return Math.min(1, s.res.troops / s.startTroops);
}

/**
 * 星级规则：
 * 1. 先看保存率（90% 以上三星，75% 以上两星）；
 * 2. 士气低于 35 扣一星；
 * 3. 再按关卡目标扣分（限时、护送、避战）。
 */
export function levelScore(level: Level, s: GameState): LevelScore {
  const ratio = saveRatio(s);
  const notes: string[] = [];
  let star = ratio >= 0.9 ? 3 : ratio >= 0.75 ? 2 : 1;
  notes.push(`保存率 ${Math.round(ratio * 100)}%`);

  if (s.res.morale < 35) {
    star = Math.max(1, star - 1);
    notes.push('士气涣散，扣一星');
  }

  const obj = level.objective;
  if (obj.kind === 'deadline' && s.battleRoundsMax > (obj.limit ?? 4)) {
    star = Math.max(1, star - 1);
    notes.push(`战斗拖到第 ${s.battleRoundsMax} 回合，超出限时`);
  }
  if (obj.kind === 'escort' && s.escortHp < (obj.target ?? 60)) {
    star = Math.max(1, star - 1);
    notes.push(`护送目标只剩 ${s.escortHp}%`);
  }
  if (obj.kind === 'evade' && s.battles > (obj.target ?? 0)) {
    star = Math.max(1, star - 1);
    notes.push(`开战 ${s.battles} 次，超出避战要求`);
  }

  return { star: Math.max(1, Math.min(3, star)), ratio, notes };
}

export function totalStars(s: GameState): number {
  return s.stars.reduce((n: number, v) => n + (v ?? 0), 0);
}

export function maxStars(s: GameState): number {
  return s.stars.length * 3;
}

export interface EndingTier {
  tier: 1 | 2 | 3;
  title: string;
  text: string;
}

/** 按总星数给三种结局评价 */
export function endingTier(stars: number, max: number, troops: number): EndingTier {
  const pct = max > 0 ? stars / max : 0;
  if (pct >= 0.85 && troops >= 45) {
    return {
      tier: 3,
      title: '用兵如神',
      text: '一路转战，损失很小，部队成建制到达陕北。这已经接近当时最好的结果。',
    };
  }
  if (pct >= 0.6) {
    return {
      tier: 2,
      title: '红旗不倒',
      text: '一路转战，虽有损失，但红旗始终没有倒。长征的胜利，本来就是靠这样的代价换来的。',
    };
  }
  return {
    tier: 1,
    title: '星火犹存',
    text: '部队减员很大，但队伍还在，火种还在。能走到会宁，本身就是奇迹。',
  };
}

/** 当前满足的成就（幂等，可反复调用） */
export function satisfiedAchievements(s: GameState): string[] {
  const done = s.stars.filter((v) => v !== null) as number[];
  const allLevelsDone = done.length >= s.stars.length;
  const out: string[] = [];
  const add = (id: string, ok: boolean) => {
    if (ok) out.push(id);
  };

  add('first', done.length >= 1);
  add('xiangjiang', (s.ratios[1] ?? 0) >= 0.7);
  add('noretreat', allLevelsDone && s.retreats === 0);
  add('allstar', allLevelsDone && done.every((v) => v === 3));
  add('survivor', s.phase === 'ending' && s.res.troops >= 40);
  add('wiki', s.wiki.length >= s.wikiTotal);
  add('formation', s.usedFormations.length >= 3);
  add('scholar', s.eventsSeen.length >= s.eventsTotal);
  add('iron', s.phase === 'ending' && s.minTroops >= 30);
  add(
    'noscratch',
    done.some((v, i) => v === 3 && (s.ratios[i] ?? 0) >= 0.95),
  );

  return ACHIEVEMENTS.filter((a) => out.includes(a.id)).map((a) => a.id);
}
