/**
 * 游戏主状态机：纯函数，(旧状态, 玩家操作) → 新状态。
 * 所有随机性都走 state.rng，因此同一存档重放的结果一致。
 */
import { battleAftermath, resolveRound, startBattle, type BattleCtx } from './battle';
import { ACHV_BY_ID, COMP_BASE, FORMATION_IDS, INITIAL_RES, VERSION } from './config';
import { EVENTS, EVENT_BY_ID, LEVELS, WIKI_COUNT } from '../data';
import { applyFx, applyStarvation, clamp } from './resources';
import { rand, seedFromNow } from './rng';
import { levelScore, satisfiedAchievements } from './scoring';
import type {
  BattleActionId,
  Composition,
  Difficulty,
  EventCard,
  FormationId,
  GameState,
  Level,
  Option,
  Scene,
} from './types';

/** 每关之间的行军损耗与沿途补给 */
export const MARCH_FX = { morale: -3, food: -5, stamina: -8 };
export const RESUPPLY_FX = { morale: 2, food: 8, ammo: 6, stamina: 12, troops: 3 };

export function clone(s: GameState): GameState {
  return {
    ...s,
    res: { ...s.res },
    comp: { ...s.comp },
    mod: { ...s.mod },
    battle: s.battle ? { ...s.battle, log: [...s.battle.log] } : null,
    stars: [...s.stars],
    ratios: [...s.ratios],
    achv: [...s.achv],
    wiki: [...s.wiki],
    usedFormations: [...s.usedFormations],
    eventsSeen: [...s.eventsSeen],
    log: [...s.log],
  };
}

export function pushLog(s: GameState, text: string, kind: GameState['log'][number]['kind'] = 'story'): void {
  if (!text) return;
  s.log.push({ text, kind });
  if (s.log.length > 60) s.log.splice(0, s.log.length - 60);
}

export function levelOf(s: GameState): Level {
  return LEVELS[Math.min(LEVELS.length - 1, Math.max(0, s.level - 1))];
}

export function sceneOf(s: GameState): Scene | null {
  const lv = levelOf(s);
  return lv.scenes[s.scene] ?? null;
}

export function eventCard(s: GameState): EventCard | null {
  return s.pendingEvent ? (EVENT_BY_ID.get(s.pendingEvent) ?? null) : null;
}

export function createGame(diff: Difficulty = 'normal', seed: number = seedFromNow()): GameState {
  const [v, next] = rand(seed);
  const s: GameState = {
    version: VERSION,
    seed,
    rng: next,
    diff,
    level: 1,
    scene: 0,
    phase: 'scene',
    res: { ...INITIAL_RES },
    comp: { ...COMP_BASE },
    formation: 'echelon',
    startTroops: INITIAL_RES.troops,
    turns: 0,
    battles: 0,
    retreats: 0,
    escortHp: 100,
    battleRoundsMax: 0,
    mod: { enemy: 0 },
    battle: null,
    pendingEvent: null,
    eventFired: false,
    stars: LEVELS.map(() => null),
    ratios: LEVELS.map(() => null),
    wikiTotal: WIKI_COUNT,
    eventsTotal: EVENTS.length,
    achv: [],
    wiki: [],
    usedFormations: ['echelon'],
    eventsSeen: [],
    minTroops: INITIAL_RES.troops,
    log: [],
    steps: 0,
  };
  pushLog(s, `从瑞金出发。${v > 0.5 ? '秋雨初歇，道路泥泞。' : '天色阴沉的十月清晨。'}`, 'system');
  return s;
}

function ctx(s: GameState): BattleCtx {
  return { diff: s.diff, level: s.level, formation: s.formation, comp: s.comp };
}

function touch(s: GameState): void {
  s.minTroops = Math.min(s.minTroops, s.res.troops);
  s.res = applyStarvation(s.res);
}

function afterStep(s: GameState): GameState {
  const lv = levelOf(s);
  if (!s.eventFired && lv.event && s.scene >= 1) {
    s.eventFired = true;
    s.pendingEvent = lv.event;
    s.phase = 'event';
    pushLog(s, `意外情况：${EVENT_BY_ID.get(lv.event)?.title ?? ''}`, 'system');
    return s;
  }
  if (s.scene >= lv.scenes.length) return finishLevel(s);
  s.phase = 'scene';
  return s;
}

function finishLevel(s: GameState): GameState {
  const lv = levelOf(s);
  const idx = s.level - 1;
  const sc = levelScore(lv, s);
  s.stars[idx] = Math.max(s.stars[idx] ?? 0, sc.star);
  s.ratios[idx] = Math.max(s.ratios[idx] ?? 0, sc.ratio);
  s.wiki = s.wiki.includes(lv.wiki.id) ? s.wiki : [...s.wiki, lv.wiki.id];
  if (lv.after) s.res = applyFx(s.res, lv.after, s.diff);
  s.battle = null;
  s.pendingEvent = null;
  s.phase = 'result';
  touch(s);
  syncAchievements(s);
  return s;
}

export function syncAchievements(s: GameState): void {
  const ids = satisfiedAchievements(s);
  const fresh = ids.filter((id) => !s.achv.includes(id));
  if (!fresh.length) return;
  s.achv = [...s.achv, ...fresh];
  for (const id of fresh) pushLog(s, `达成成就：${ACHV_BY_ID.get(id)?.name ?? id}`, 'achv');
}

/** 选择一个决策 */
export function chooseOption(s: GameState, index: number): GameState {
  if (s.phase !== 'scene' && s.phase !== 'event') return s;
  const st = clone(s);
  const lv = levelOf(st);

  let opt: Option | undefined;
  if (st.phase === 'event') {
    const ev = eventCard(st);
    opt = ev?.opts[index];
    if (ev && !st.eventsSeen.includes(ev.id)) st.eventsSeen = [...st.eventsSeen, ev.id];
    st.pendingEvent = null;
  } else {
    opt = lv.scenes[st.scene]?.opts[index];
  }
  if (!opt) return s;

  st.res = applyFx(st.res, opt.fx, st.diff);
  if (opt.escort) st.escortHp = clamp(st.escortHp + opt.escort, 0, 100);
  if (opt.wiki && !st.wiki.includes(opt.wiki)) st.wiki = [...st.wiki, opt.wiki];
  if (opt.mod?.enemy) st.mod = { enemy: st.mod.enemy + opt.mod.enemy };
  pushLog(st, opt.say ?? '', 'story');
  st.steps += 1;

  if (st.phase === 'scene') {
    st.turns += 1;
    st.scene += 1;
    touch(st);
  }

  if (opt.battle) {
    st.battle = startBattle(opt.battle, ctx(st), st.mod);
    st.battles += 1;
    st.phase = 'battle';
    pushLog(st, st.battle.log[0] ?? '', 'battle');
    return st;
  }
  return afterStep(st);
}

/** 战斗中的一个行动 */
export function resolveBattleAction(s: GameState, action: BattleActionId): GameState {
  if (s.phase !== 'battle' || !s.battle) return s;
  const st = clone(s);
  const battle = st.battle!;
  const out = resolveRound(battle, st.res, action, ctx(st), st.rng);
  st.battle = out.battle;
  st.res = out.res;
  st.rng = out.rng;
  if (action === 'retreat') st.retreats += 1;
  st.battleRoundsMax = Math.max(st.battleRoundsMax, out.battle.round - 1);
  for (const line of out.lines) pushLog(st, line, 'battle');
  touch(st);

  if (st.battle.over) {
    const aft = battleAftermath(st.battle);
    st.res = applyFx(st.res, aft.fx, st.diff);
    pushLog(st, aft.text, 'battle');
    st.battle = { ...st.battle, log: [...st.battle.log] };
    touch(st);
    return afterStep(st);
  }
  return st;
}

/** 结算界面 → 下一关（或结局） */
export function nextLevel(s: GameState): GameState {
  if (s.phase !== 'result') return s;
  const st = clone(s);
  if (st.level >= LEVELS.length) {
    st.phase = 'ending';
    syncAchievements(st);
    return st;
  }
  st.level += 1;
  st.scene = 0;
  st.phase = 'scene';
  st.turns = 0;
  st.battles = 0;
  st.retreats = 0;
  st.escortHp = 100;
  st.battleRoundsMax = 0;
  st.mod = { enemy: 0 };
  st.battle = null;
  st.pendingEvent = null;
  st.eventFired = false;
  st.res = applyFx(st.res, MARCH_FX, st.diff);
  st.res = applyFx(st.res, RESUPPLY_FX, st.diff);
  st.startTroops = st.res.troops;
  pushLog(st, `向${levelOf(st).place}开进。部队就地休整，补充粮食、弹药与体力。`, 'system');
  return st;
}

export function setFormation(s: GameState, f: FormationId): GameState {
  if (!FORMATION_IDS.includes(f as (typeof FORMATION_IDS)[number])) return s;
  const st = clone(s);
  st.formation = f;
  if (!st.usedFormations.includes(f)) st.usedFormations = [...st.usedFormations, f];
  syncAchievements(st);
  return st;
}

export function setComp(s: GameState, comp: Composition): GameState {
  const front = clamp(Math.round(comp.front), 15, 45);
  const rear = clamp(Math.round(comp.rear), 10, 35);
  if (front + rear > 70) return s;
  const st = clone(s);
  st.comp = { front, rear };
  return st;
}
