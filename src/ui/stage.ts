/** 右侧主面板：剧情、事件卡、战斗、结算、结局五种界面。 */
import { canAfford } from '../core/resources';
import {
  ACHIEVEMENTS,
  ACTION_IDS,
  BATTLE_ACTIONS,
  COMP_BASE,
  DIFFICULTY,
  FORMATIONS,
  FORMATION_IDS,
  TERRAIN,
} from '../core/config';
import { levelOf } from '../core/engine';
import { endingTier, levelScore, maxStars, totalStars } from '../core/scoring';
import { EVENTS, FINALE, LEVELS, WIKI_COUNT } from '../data';
import type { BattleActionId, Composition, FormationId, GameState, Option } from '../core/types';
import { clear, h, on } from './dom';
import { costText, fxText, hasGain, pct, starText } from './format';

export interface StageApi {
  choose: (i: number) => void;
  battle: (a: BattleActionId) => void;
  formation: (f: FormationId) => void;
  comp: (c: Composition) => void;
  next: () => void;
  open: (kind: 'wiki' | 'achv' | 'help' | 'settings') => void;
  restart: () => void;
}

/** 关卡目标进度文案 */
export function objectiveText(s: GameState): { text: string; met: boolean } {
  const lv = levelOf(s);
  const obj = lv.objective;
  const ratio = s.startTroops > 0 ? Math.min(1, s.res.troops / s.startTroops) : 0;
  switch (obj.kind) {
    case 'escort':
      return {
        text: `目标：${obj.label}　当前 ${s.escortHp}%`,
        met: s.escortHp >= (obj.target ?? 60),
      };
    case 'deadline':
      return {
        text: `目标：${obj.label}　已战 ${s.battleRoundsMax} 回合`,
        met: s.battleRoundsMax === 0 || s.battleRoundsMax <= (obj.limit ?? 4),
      };
    case 'evade':
      return {
        text: `目标：${obj.label}　已开战 ${s.battles} 次`,
        met: s.battles <= (obj.target ?? 0),
      };
    default:
      return {
        text: `目标：${obj.label}　保存率 ${pct(ratio)}`,
        met: ratio >= 0.9,
      };
  }
}

function choiceButton(i: number, opt: Option, diff: GameState['diff'], api: StageApi): HTMLButtonElement {
  const cost = fxText(opt.fx, diff);
  const label = cost ? (hasGain(opt.fx) ? '影响：' : '消耗：') + cost : '无直接消耗';
  const btn = h(
    'button',
    { class: 'choice', type: 'button' },
    h('span', { class: 'idx', text: String(i + 1) }),
    h(
      'span',
      {},
      h('span', { class: 't', text: opt.t }),
      h('span', { class: 'd', text: opt.d }),
      h('span', { class: 'cost', text: label }),
    ),
  );
  on(btn, 'click', () => api.choose(i));
  return btn;
}

function renderScene(root: HTMLElement, s: GameState, api: StageApi): void {
  const lv = levelOf(s);
  const scene = lv.scenes[s.scene];
  if (!scene) return;
  const title = lv.sceneTitle[s.scene] ?? '';
  root.append(
    h('h2', { text: `${lv.name}　·　${title}` }),
    h('div', { class: 'objective', text: objectiveText(s).text }),
    h('p', { text: scene.nar }),
    h('div', { class: 'choices' }, ...scene.opts.map((o, i) => choiceButton(i, o, s.diff, api))),
    h('div', { class: 'quote', text: '提示：决策会改变兵力、士气、体力、粮食和弹药，也会影响后面的战斗。' }),
  );
}

function renderEvent(root: HTMLElement, s: GameState, api: StageApi): void {
  const ev = EVENTS.find((e) => e.id === s.pendingEvent);
  if (!ev) return;
  root.append(
    h('h2', { text: '意外情况' }),
    h('div', { class: 'objective', text: objectiveText(s).text }),
    h('div', { class: 'event-card' }, h('h3', { text: ev.title }), h('p', { text: ev.text })),
    h('div', { class: 'choices' }, ...ev.opts.map((o, i) => choiceButton(i, o, s.diff, api))),
  );
}

function renderBattle(root: HTMLElement, s: GameState, api: StageApi): void {
  const b = s.battle;
  if (!b) return;
  const t = TERRAIN[b.terrain];
  const enemyPct = b.troops0 > 0 ? (b.troops / b.troops0) * 100 : 0;
  const fm = FORMATIONS[s.formation]!;

  const vs = h('div', { class: 'vs' });
  vs.innerHTML =
    '<div class="side mine"><div class="who">我军</div>' +
    `<div class="num">兵力 ${s.res.troops}</div>` +
    `<div class="bar"><i style="width:${Math.min(100, s.res.troops)}%"></i></div>` +
    `<div class="sub">士气 ${s.res.morale}　体力 ${s.res.stamina}　弹药 ${s.res.ammo}</div></div>` +
    '<div class="mid">对<br>阵</div>' +
    `<div class="side"><div class="who">敌军 · ${b.name}</div>` +
    `<div class="num">兵力 ${b.troops}</div>` +
    `<div class="bar"><i style="width:${enemyPct}%"></i></div>` +
    `<div class="sub">${t.label}　第 ${b.round} 回合</div></div>`;

  const formRow = h('div', { class: 'formbar' }, h('span', { class: 'lbl', text: '阵型' }));
  for (const id of FORMATION_IDS) {
    const f = FORMATIONS[id]!;
    const pill = h('button', {
      class: `pill${s.formation === id ? ' on' : ''}`,
      type: 'button',
      text: f.label,
      title: f.note,
    });
    on(pill, 'click', () => api.formation(id));
    formRow.append(pill);
  }
  formRow.append(
    h('span', {
      class: 'formnote',
      text: `${fm.note}（攻 ×${fm.atk.toFixed(2)}，守 ×${fm.def.toFixed(2)}）`,
    }),
  );

  const presets: { label: string; c: Composition }[] = [
    { label: '突击', c: { front: 40, rear: 15 } },
    { label: '均衡', c: { ...COMP_BASE } },
    { label: '稳守', c: { front: 20, rear: 30 } },
  ];
  const compRow = h('div', { class: 'formbar' }, h('span', { class: 'lbl', text: '编成' }));
  for (const p of presets) {
    const onIt = s.comp.front === p.c.front && s.comp.rear === p.c.rear;
    const pill = h('button', {
      class: `pill${onIt ? ' on' : ''}`,
      type: 'button',
      text: `${p.label} ${p.c.front}/${100 - p.c.front - p.c.rear}/${p.c.rear}`,
      title: '前卫 / 本队 / 后卫',
    });
    on(pill, 'click', () => api.comp(p.c));
    compRow.append(pill);
  }
  compRow.append(h('span', { class: 'formnote', text: '前卫多则攻强，后卫多则伤亡小' }));

  const actions = h('div', { class: 'choices grid2' });
  for (const id of ACTION_IDS) {
    const a = BATTLE_ACTIONS[id]!;
    const afford = id === 'retreat' || canAfford(s.res, a.cost);
    const cost = costText(a.cost, s.diff);
    const btn = h(
      'button',
      { class: 'choice', type: 'button', disabled: !afford },
      h('span', { class: 'idx', text: a.label.slice(0, 1) }),
      h(
        'span',
        {},
        h('span', { class: 't', text: a.label }),
        h('span', { class: 'd', text: a.note }),
        h('span', { class: 'cost', text: cost ? '消耗：' + cost : '无消耗' }),
      ),
    );
    on(btn, 'click', () => api.battle(id));
    actions.append(btn);
  }

  const log = h('ul', { class: 'battlelog' });
  for (const line of b.log.slice(-4)) log.append(h('li', { text: line }));

  root.append(
    h('h2', { text: `战斗　·　${b.name}（${t.label}）` }),
    h('div', { class: 'objective', text: objectiveText(s).text }),
    vs,
    formRow,
    compRow,
    actions,
    log,
  );
}

function renderResult(root: HTMLElement, s: GameState, api: StageApi): void {
  const lv = levelOf(s);
  const idx = s.level - 1;
  const star = s.stars[idx] ?? 1;
  const sc = levelScore(lv, s);
  const ratio = s.startTroops > 0 ? Math.min(1, s.res.troops / s.startTroops) : 0;
  const obj = objectiveText(s);

  const stars = h('div', { class: 'stars' }, starText(star));

  const kv = h('div', { class: 'kv' });
  const items: [string, string][] = [
    ['剩余兵力', String(s.res.troops)],
    ['士气', String(s.res.morale)],
    ['体力', String(s.res.stamina)],
    ['粮食', String(s.res.food)],
    ['弹药', String(s.res.ammo)],
    ['本关保存率', pct(ratio)],
  ];
  for (const [k, v] of items) kv.append(h('div', {}, h('span', { text: k }), h('b', { text: v })));

  const btn = h(
    'button',
    { class: 'choice primary', type: 'button' },
    h('span', { class: 'idx', text: s.level >= LEVELS.length ? '终' : '→' }),
    h(
      'span',
      {},
      h('span', {
        class: 't',
        text: s.level >= LEVELS.length ? '走向会宁' : `继续前进：${LEVELS[s.level]?.name ?? ''}`,
      }),
      h('span', { class: 'd', text: '部队就地休整，补充粮食、弹药与体力。' }),
    ),
  );
  on(btn, 'click', () => api.next());

  root.append(
    h('h2', { text: `第 ${s.level} 关达成　·　${lv.name}` }),
    stars,
    h('div', {
      class: `objective${obj.met ? ' met' : ''}`,
      text: `${obj.text}　${obj.met ? '（达成）' : '（未达成）'}`,
    }),
    kv,
    h('p', { class: 'plain', text: lv.epilogue }),
    h('div', {
      class: 'quote',
      text: `已解锁长征百科：《${lv.wiki.title}》${sc.notes.length > 1 ? '　' + sc.notes.slice(1).join('；') : ''}`,
    }),
    btn,
  );
}

function renderEnding(root: HTMLElement, s: GameState, api: StageApi): void {
  const total = totalStars(s);
  const max = maxStars(s);
  const tier = endingTier(total, max, s.res.troops);
  const kv = h('div', { class: 'kv' });
  const items: [string, string][] = [
    ['总星数', `${total} / ${max}`],
    ['剩余兵力', String(s.res.troops)],
    ['士气', String(s.res.morale)],
    ['百科条目', `${s.wiki.length} / ${WIKI_COUNT}`],
    ['成就', `${s.achv.length} / ${ACHIEVEMENTS.length}`],
    ['难度', DIFFICULTY[s.diff].label],
  ];
  for (const [k, v] of items) kv.append(h('div', {}, h('span', { text: k }), h('b', { text: v })));

  const tags = h('div', { class: 'tags' });
  for (const a of ACHIEVEMENTS) {
    const got = s.achv.includes(a.id);
    tags.append(
      h('span', { class: `tag${got ? ' on' : ''}`, text: `${got ? '★' : '☆'} ${a.name}`, title: a.desc }),
    );
  }

  const b1 = h(
    'button',
    { class: 'choice', type: 'button' },
    h('span', { class: 'idx', text: '书' }),
    h(
      'span',
      {},
      h('span', { class: 't', text: '查看长征百科' }),
      h('span', { class: 'd', text: '八关史事与会师，逐一回顾。' }),
    ),
  );
  on(b1, 'click', () => api.open('wiki'));

  const b2 = h(
    'button',
    { class: 'choice', type: 'button' },
    h('span', { class: 'idx', text: '↻' }),
    h(
      'span',
      {},
      h('span', { class: 't', text: '再走一次长征' }),
      h('span', { class: 'd', text: '重新开始，挑战更高评价。' }),
    ),
  );
  on(b2, 'click', () => api.restart());

  root.append(
    h('h2', { text: FINALE.title }),
    h('p', { class: 'plain', text: FINALE.text }),
    kv,
    h('div', { class: 'quote', text: `评价：${tier.title}——${tier.text}` }),
    tags,
    h('div', { class: 'choices' }, b1, b2),
  );
}

export function renderStage(root: HTMLElement, s: GameState, api: StageApi): void {
  clear(root);
  switch (s.phase) {
    case 'scene':
      renderScene(root, s, api);
      break;
    case 'event':
      renderEvent(root, s, api);
      break;
    case 'battle':
      renderBattle(root, s, api);
      break;
    case 'result':
      renderResult(root, s, api);
      break;
    case 'ending':
      renderEnding(root, s, api);
      break;
  }
  root.scrollTop = 0;
}
