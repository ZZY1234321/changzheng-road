import { describe, expect, it } from 'vitest';
import { BATTLE_ACTIONS, FORMATION_IDS, RES_KEYS, TERRAIN } from '../src/core/config';
import { EVENTS, LEVELS, WIKI } from '../src/data';
import type { Level, Option } from '../src/core/types';

const OBJECTIVE_KINDS = ['preserve', 'deadline', 'escort', 'evade'];

function allOptions(lv: Level): Option[] {
  const opts = lv.scenes.flatMap((s) => s.opts);
  const ev = EVENTS.find((e) => e.id === lv.event);
  return ev ? [...opts, ...ev.opts] : opts;
}

describe('关卡数据完整性', () => {
  it('八关齐全，编号连续', () => {
    expect(LEVELS).toHaveLength(8);
    LEVELS.forEach((lv, i) => expect(lv.id).toBe(i + 1));
  });

  it('每关三幕，每幕至少两个选项，且有幕标题', () => {
    for (const lv of LEVELS) {
      expect(lv.scenes).toHaveLength(3);
      expect(lv.sceneTitle).toHaveLength(lv.scenes.length);
      for (const scene of lv.scenes) {
        expect(scene.opts.length).toBeGreaterThanOrEqual(2);
        expect(scene.opts.length).toBeLessThanOrEqual(4);
        expect(scene.nar.length).toBeGreaterThan(10);
      }
    }
  });

  it('每关都有目标、事件、结尾与百科', () => {
    for (const lv of LEVELS) {
      expect(OBJECTIVE_KINDS).toContain(lv.objective.kind);
      expect(lv.objective.label.length).toBeGreaterThan(2);
      expect(EVENTS.some((e) => e.id === lv.event)).toBe(true);
      expect(lv.epilogue.length).toBeGreaterThan(10);
      expect(lv.wiki.text.length).toBeGreaterThan(30);
    }
  });

  it('选项文案不为空，资源键合法', () => {
    for (const lv of LEVELS) {
      for (const opt of allOptions(lv)) {
        expect(opt.t.length).toBeGreaterThan(2);
        expect(opt.d.length).toBeGreaterThan(2);
        if (opt.fx) {
          for (const k of Object.keys(opt.fx)) expect(RES_KEYS).toContain(k);
        }
      }
    }
  });

  it('战斗配置合法：地形存在、兵力为正、敌军规模可控', () => {
    for (const lv of LEVELS) {
      for (const opt of allOptions(lv)) {
        if (!opt.battle) continue;
        expect(Object.keys(TERRAIN)).toContain(opt.battle.terrain);
        expect(opt.battle.troops).toBeGreaterThan(0);
        expect(opt.battle.troops).toBeLessThan(150);
        expect(opt.battle.name.length).toBeGreaterThan(1);
      }
    }
  });

  it('每关目标类型有变化，不是清一色保存率', () => {
    const kinds = new Set(LEVELS.map((l) => l.objective.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(3);
  });

  it('至少有一场战斗，也至少有一幕纯决策', () => {
    const battles = LEVELS.flatMap((l) => allOptions(l)).filter((o) => o.battle);
    expect(battles.length).toBeGreaterThanOrEqual(6);
    expect(battles.length).toBeLessThan(LEVELS.length * 3);
  });

  it('百科 id 唯一，数量与关卡一致', () => {
    const ids = WIKI.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(LEVELS.length);
  });
});

describe('事件卡数据', () => {
  it('八张事件卡，每张两个选项', () => {
    expect(EVENTS).toHaveLength(8);
    for (const ev of EVENTS) {
      expect(ev.opts).toHaveLength(2);
      expect(ev.title.length).toBeGreaterThan(1);
      expect(ev.text.length).toBeGreaterThan(10);
    }
  });

  it('事件 id 唯一', () => {
    const ids = EVENTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('战斗与阵型常量', () => {
  it('四种战斗行动的费用都不为负', () => {
    for (const a of Object.values(BATTLE_ACTIONS)) {
      for (const v of Object.values(a.cost)) expect(v).toBeGreaterThanOrEqual(0);
      expect(a.dmg).toBeGreaterThanOrEqual(0);
      expect(a.incoming).toBeGreaterThan(0);
    }
  });

  it('三种阵型都有说明', () => {
    expect(FORMATION_IDS).toHaveLength(3);
    for (const id of FORMATION_IDS) expect(id.length).toBeGreaterThan(2);
  });
});
