/** 全部可调参数集中在这里：地形、阵型、战斗行动、难度、资源、成就。 */
import type { Achievement, BattleAction, Difficulty, Formation, Res, ResKey, TerrainId } from './types';

export const VERSION = 4;
export const SAVE_KEY = 'changzheng-save-v4';

export const RES_META: Record<ResKey, { label: string; max: number; hint: string }> = {
  troops: { label: '兵力', max: 120, hint: '能战斗的人；低于 30 就很难再打硬仗' },
  morale: { label: '士气', max: 100, hint: '士气低时攻击力下降，低于 30 触发溃散' },
  stamina: { label: '体力', max: 100, hint: '连续行军会消耗，低于 20 攻击力下降' },
  food: { label: '粮食', max: 100, hint: '断粮每回合损失士气与兵力' },
  ammo: { label: '弹药', max: 100, hint: '强攻消耗弹药，打光了只能迂回或稳守' },
};

export const RES_KEYS: ResKey[] = ['troops', 'morale', 'stamina', 'food', 'ammo'];

export const INITIAL_RES: Res = { troops: 100, morale: 70, stamina: 80, food: 60, ammo: 40 };

export const TERRAIN: Record<TerrainId, { label: string; atk: number; def: number; note: string }> = {
  plain: { label: '平原', atk: 1.0, def: 1.0, note: '无遮无挡，谁人多谁占便宜' },
  hill: { label: '丘陵', atk: 0.95, def: 1.12, note: '丘陵利于防守，进攻方要仰攻' },
  river: { label: '河流', atk: 0.85, def: 1.25, note: '渡河时阵形散乱，最怕半渡而击' },
  mountain: { label: '山地', atk: 0.9, def: 1.2, note: '山地行军慢，但居高临下易守' },
  pass: { label: '隘口', atk: 0.8, def: 1.35, note: '一夫当关，正面强攻代价极大' },
  snow: { label: '雪山', atk: 0.85, def: 1.1, note: '严寒本身就在消耗部队' },
  marsh: { label: '草地', atk: 0.9, def: 1.05, note: '沼泽拖慢行军，掉队的人很难找回来' },
};

export const FORMATIONS: Record<string, Formation> = {
  wedge: {
    id: 'wedge',
    label: '锋矢',
    atk: 1.15,
    def: 1.1,
    note: '集中兵力猛冲，平原丘陵上冲击力最强',
    terrainBonus: { terrains: ['plain', 'hill'], atk: 1.08 },
  },
  echelon: {
    id: 'echelon',
    label: '雁行',
    atk: 1.0,
    def: 0.95,
    note: '梯次展开，攻守均衡，适合山地与隘口',
    terrainBonus: { terrains: ['mountain', 'pass'], def: 0.88 },
  },
  square: {
    id: 'square',
    label: '方圆',
    atk: 0.85,
    def: 0.72,
    note: '收缩固守，伤亡最小但很难歼灭敌人',
    terrainBonus: { terrains: ['river', 'pass'], def: 0.9 },
  },
};

export const FORMATION_IDS = ['wedge', 'echelon', 'square'] as const;

export const BATTLE_ACTIONS: Record<string, BattleAction> = {
  assault: {
    id: 'assault',
    label: '强攻',
    dmg: 1.15,
    incoming: 1.0,
    cost: { ammo: 8, stamina: 6 },
    note: '火力压制，突击当面之敌',
  },
  hold: {
    id: 'hold',
    label: '稳守',
    dmg: 0.62,
    incoming: 0.7,
    cost: {},
    note: '依托地形固守，磨掉敌人锐气',
  },
  flank: {
    id: 'flank',
    label: '迂回',
    dmg: 0.95,
    incoming: 0.45,
    cost: { stamina: 10, food: 4 },
    note: '从侧翼包抄，减少正面伤亡',
  },
  retreat: {
    id: 'retreat',
    label: '撤退',
    dmg: 0,
    incoming: 0.25,
    cost: {},
    note: '脱离战斗，士气与兵力受损',
  },
};

export const ACTION_IDS = ['assault', 'hold', 'flank', 'retreat'] as const;

export const DIFFICULTY: Record<
  Difficulty,
  { label: string; enemy: number; cost: number; gain: number; note: string }
> = {
  easy: { label: '从容', enemy: 0.8, cost: 0.9, gain: 1.15, note: '敌军较弱，消耗更少，适合先看剧情' },
  normal: { label: '标准', enemy: 1.0, cost: 1.0, gain: 1.0, note: '按史实难度设计的基准值' },
  hard: { label: '艰难', enemy: 1.25, cost: 1.15, gain: 0.9, note: '敌军更强、消耗更大，容错很低' },
};

export const COMP_BASE = { front: 30, rear: 20 };

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', name: '首战告捷', desc: '完成第一关' },
  { id: 'xiangjiang', name: '力挽狂澜', desc: '湘江一役保存七成以上兵力' },
  { id: 'noretreat', name: '寸土不让', desc: '全程没有下令撤退' },
  { id: 'allstar', name: '用兵如神', desc: '八关全部三星' },
  { id: 'survivor', name: '星火不灭', desc: '会师时仍有四十以上兵力' },
  { id: 'wiki', name: '博古通今', desc: '解锁全部长征百科条目' },
  { id: 'formation', name: '阵法娴熟', desc: '锋矢、雁行、方圆三种阵型都用过' },
  { id: 'scholar', name: '身经百战', desc: '触发全部八张事件卡' },
  { id: 'iron', name: '铁流后卫', desc: '全程兵力没有低于三十' },
  { id: 'noscratch', name: '兵不血刃', desc: '某一关以九成五以上保存率拿到三星' },
];

export const ACHV_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
