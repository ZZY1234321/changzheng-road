/** 全局类型定义：状态、关卡数据、战斗与计分的接口约定。 */

export type ResKey = 'troops' | 'morale' | 'stamina' | 'food' | 'ammo';
export type Res = Record<ResKey, number>;
export type ResFx = Partial<Res>;
export type Difficulty = 'easy' | 'normal' | 'hard';

export type TerrainId = 'plain' | 'hill' | 'river' | 'mountain' | 'pass' | 'snow' | 'marsh';
export type FormationId = 'wedge' | 'echelon' | 'square';
export type BattleActionId = 'assault' | 'hold' | 'flank' | 'retreat';

/** 关卡目标：决定星级怎么算 */
export type ObjectiveKind = 'preserve' | 'deadline' | 'escort' | 'evade';

export interface Objective {
  kind: ObjectiveKind;
  /** deadline：战斗回合上限；escort：护送目标的最低完好度；evade：允许开战的次数 */
  limit?: number;
  target?: number;
  label: string;
}

export type Phase = 'scene' | 'event' | 'battle' | 'result' | 'ending';

export interface BattleCfg {
  name: string;
  troops: number;
  terrain: TerrainId;
  /** 阻止型战斗：坚持到第 N 回合即算完成任务 */
  holdRounds?: number;
}

/** 一个决策选项 */
export interface Option {
  /** 选项标题 */
  t: string;
  /** 一句话说明 */
  d: string;
  fx?: ResFx;
  /** 选后的战报文案 */
  say?: string;
  /** 改变后续战斗的敌军规模（百分比） */
  mod?: { enemy?: number };
  battle?: BattleCfg;
  /** 对护送目标的影响（百分点） */
  escort?: number;
  /** 解锁的百科条目 */
  wiki?: string;
}

export interface Scene {
  nar: string;
  opts: Option[];
}

export interface Level {
  id: number;
  name: string;
  date: string;
  place: string;
  brief: string;
  objective: Objective;
  sceneTitle: string[];
  scenes: Scene[];
  /** 本关固定触发的事件卡 id（在第一幕之后） */
  event: string;
  epilogue: string;
  wiki: { id: string; title: string; text: string };
  /** 关卡结束后的额外影响（如湘江战役后的士气打击） */
  after?: ResFx;
}

export interface EventCard {
  id: string;
  title: string;
  text: string;
  opts: [Option, Option];
}

export interface Formation {
  id: FormationId;
  label: string;
  atk: number;
  def: number;
  note: string;
  /** 特定地形上的额外加成（攻或守） */
  terrainBonus?: { terrains: TerrainId[]; atk?: number; def?: number };
}

export interface BattleAction {
  id: BattleActionId;
  label: string;
  dmg: number;
  incoming: number;
  cost: ResFx;
  note: string;
}

export interface BattleState {
  name: string;
  terrain: TerrainId;
  troops0: number;
  troops: number;
  round: number;
  pressure: number;
  holdRounds: number;
  over: boolean;
  result: '' | 'win' | 'rout' | 'retreat' | 'hold';
  log: string[];
}

export interface Composition {
  /** 前卫占比（%），后卫占比另记，本队 = 100 - 前卫 - 后卫 */
  front: number;
  rear: number;
}

export interface LogEntry {
  text: string;
  kind: 'story' | 'battle' | 'achv' | 'system';
}

export interface GameState {
  version: number;
  seed: number;
  rng: number;
  diff: Difficulty;
  level: number;
  scene: number;
  phase: Phase;
  res: Res;
  comp: Composition;
  formation: FormationId;
  startTroops: number;
  turns: number;
  battles: number;
  retreats: number;
  escortHp: number;
  battleRoundsMax: number;
  mod: { enemy: number };
  battle: BattleState | null;
  pendingEvent: string | null;
  eventFired: boolean;
  stars: (number | null)[];
  /** 每关的保存率，用于成就判定 */
  ratios: (number | null)[];
  /** 百科与事件总数（数据驱动，存档里带上以便迁移） */
  wikiTotal: number;
  eventsTotal: number;
  achv: string[];
  wiki: string[];
  usedFormations: FormationId[];
  eventsSeen: string[];
  minTroops: number;
  log: LogEntry[];
  steps: number;
}

export interface Achievement {
  id: string;
  name: string;
  desc: string;
}
