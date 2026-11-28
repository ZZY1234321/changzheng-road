/** 页面骨架：顶部信息栏、路线图、主面板、底部战报与弹层。 */
import { ACHIEVEMENTS, DIFFICULTY, RES_KEYS, RES_META, VERSION } from '../core/config';
import { levelOf, MARCH_FX, RESUPPLY_FX } from '../core/engine';
import { FINALE, LEVELS, WIKI } from '../data';
import type { Composition, Difficulty, FormationId, GameState, BattleActionId } from '../core/types';
import { clear, h, on } from './dom';
import { fxText } from './format';
import { renderMap } from './map';
import type { RouteMap } from './phaserMap';
import { renderStage, type StageApi } from './stage';
import { UI_SCALES, type Settings } from '../core/settings';

export interface ShellApi extends Omit<StageApi, 'open'> {
  save: () => void;
  load: () => void;
  restart: () => void;
  setDiff: (d: Difficulty) => void;
  guideDone: () => void;
  reset: () => void;
  settings: () => Settings;
  setSettings: (patch: Partial<Settings>) => void;
}

type ModalKind = 'wiki' | 'achv' | 'help' | 'settings' | 'guide' | null;

export interface Shell {
  update: (s: GameState) => void;
  showGuide: () => void;
  hint: (text: string) => void;
}

export function mount(root: HTMLElement, api: ShellApi): Shell {
  clear(root);
  let state: GameState | null = null;
  let modal: ModalKind = null;

  // ---------- 骨架 ----------
  const levelNo = h('span', { class: 'badge', text: '第 1 关' });
  const levelName = h('h1', { text: '' });
  const levelDate = h('p', { class: 'date', text: '' });
  const resList = h('ul', { class: 'res' });

  const hudActions = h('div', { class: 'hud-actions' });
  for (const [label, kind] of [
    ['长征百科', 'wiki'],
    ['成就', 'achv'],
    ['帮助', 'help'],
    ['设置', 'settings'],
  ] as [string, ModalKind][]) {
    const b = h('button', { type: 'button', text: label });
    on(b, 'click', () => openModal(kind));
    hudActions.append(b);
  }

  const header = h(
    'header',
    { class: 'hud' },
    h('div', { class: 'hud-title' }, levelNo, h('div', {}, levelName, levelDate)),
    resList,
    hudActions,
  );

  // 路线图优先用 Phaser 渲染，拿不到画布时退回同内容的 SVG
  const mapSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  mapSvg.setAttribute('id', 'map');
  mapSvg.setAttribute('viewBox', '0 0 220 540');
  mapSvg.setAttribute('role', 'img');
  mapSvg.setAttribute('aria-label', '长征路线图');
  mapSvg.setAttribute('hidden', '');
  const mapHost = h('div', { id: 'map-ph' });
  const mapAlt = h(
    'ol',
    { class: 'sr-only', 'aria-label': '长征路线节点' },
    ...LEVELS.map((lv) => h('li', { text: lv.name })),
    h('li', { text: '会宁会师 1936.10' }),
  );
  const mapbox = h('aside', { class: 'mapbox' }, mapHost, mapSvg, mapAlt);

  // Phaser 有 1 MB 多，单独分包、晚一步加载：先让 SVG 版顶住首屏，
  // 引擎到位后再接管，首屏不必等它下载完。
  let route: RouteMap | null = null;
  let lastState: GameState | null = null;
  mapSvg.removeAttribute('hidden');
  void (async () => {
    try {
      const { createRouteMap } = await import('./phaserMap');
      if (!mapHost.isConnected) return;
      const created = createRouteMap(mapHost);
      if (!created) return; // 建不起来就继续用 SVG
      route = created;
      mapSvg.setAttribute('hidden', '');
      if (lastState) route.update(lastState);
    } catch {
      // 分包加载失败也只是没有画布，SVG 版照常显示
    }
  })();
  const stage = h('section', { id: 'stage', class: 'stage', 'aria-live': 'polite' });
  const layout = h('main', { class: 'layout' }, mapbox, stage);

  const logList = h('ol', { id: 'log', class: 'log' });
  const saveHint = h('span', { id: 'saveHint', text: '进度已自动存档' });
  const footActions = h('div', { class: 'foot-actions' }, saveHint);
  for (const [label, fn] of [
    ['存档', () => api.save()],
    ['读档', () => api.load()],
    ['重新开始', () => api.restart()],
  ] as [string, () => void][]) {
    const b = h('button', { type: 'button', text: label });
    on(b, 'click', () => fn());
    footActions.append(b);
  }
  const foot = h('footer', { class: 'foot' }, logList, footActions);

  const sheet = h('div', { class: 'sheet' });
  const overlay = h('div', { class: 'overlay hidden' }, sheet);
  on(overlay, 'click', (ev) => {
    if (ev.target === overlay) closeModal();
  });

  root.append(h('div', { class: 'app' }, header, layout, foot), overlay);

  // ---------- 弹层控制 ----------
  function openModal(kind: ModalKind): void {
    modal = kind;
    renderModal();
  }
  function closeModal(): void {
    modal = null;
    overlay.classList.add('hidden');
  }

  const stageApi: StageApi = {
    choose: (i: number) => api.choose(i),
    battle: (a: BattleActionId) => api.battle(a),
    formation: (f: FormationId) => api.formation(f),
    comp: (c: Composition) => api.comp(c),
    next: () => api.next(),
    open: (k) => openModal(k),
    restart: () => api.restart(),
  };

  // ---------- 各区域渲染 ----------
  function renderHeader(s: GameState): void {
    const lv = levelOf(s);
    if (s.phase === 'ending') {
      levelNo.textContent = '全程';
      levelName.textContent = '会宁会师';
      levelDate.textContent = `${FINALE.date} · ${FINALE.place}　|　难度：${DIFFICULTY[s.diff].label}`;
      return;
    }
    levelNo.textContent = `第 ${s.level} 关`;
    levelName.textContent = lv.name;
    levelDate.textContent = `${lv.date} · ${lv.place}　|　难度：${DIFFICULTY[s.diff].label}`;
  }

  function renderRes(s: GameState): void {
    clear(resList);
    for (const k of RES_KEYS) {
      const meta = RES_META[k];
      const v = s.res[k];
      const pctVal = Math.max(0, Math.min(100, (v / meta.max) * 100));
      const cls = v <= 20 ? 'low' : v >= meta.max * 0.85 ? 'hi' : '';
      const li = h(
        'li',
        { class: cls, title: meta.hint },
        h('span', { class: 'k', text: meta.label }),
        h('span', { class: 'v', text: String(v) }),
        h('span', { class: 'bar' }, h('i', { style: `width:${pctVal}%` })),
      );
      resList.append(li);
    }
  }

  function renderLog(s: GameState): void {
    clear(logList);
    for (const entry of s.log.slice(-3)) logList.append(h('li', { text: entry.text }));
  }

  function renderModal(): void {
    if (!modal || !state) {
      overlay.classList.add('hidden');
      return;
    }
    overlay.classList.remove('hidden');
    clear(sheet);
    const s = state;

    if (modal === 'wiki') {
      sheet.append(h('h2', { text: '长征百科' }));
      const items = [...WIKI, FINALE.wiki];
      let unlocked = 0;
      for (const w of items) {
        const got = s.wiki.includes(w.id);
        if (got) unlocked += 1;
        sheet.append(
          h(
            'div',
            { class: 'wiki-item' },
            h('h3', { text: got ? `《${w.title}》` : `《${w.title}》（未解锁）` }),
            h('p', { text: got ? w.text : '继续长征，走到这一关就能解锁。' }),
          ),
        );
      }
      sheet.append(
        h('p', {
          class: 'hint',
          text: `已解锁 ${Math.max(unlocked - (s.phase === 'ending' ? 1 : 0), 0)} / ${WIKI.length} 条。`,
        }),
      );
    }

    if (modal === 'achv') {
      sheet.append(h('h2', { text: '成就' }));
      for (const a of ACHIEVEMENTS) {
        const got = s.achv.includes(a.id);
        sheet.append(
          h(
            'div',
            { class: 'row' },
            h('span', { text: `${got ? '★' : '☆'} ${a.name}` }),
            h('span', { class: 'hint', text: a.desc }),
          ),
        );
      }
      sheet.append(h('p', { class: 'hint', text: `已达成 ${s.achv.length} / ${ACHIEVEMENTS.length}。` }));
    }

    if (modal === 'guide') {
      sheet.append(
        h('h2', { text: '长征路上' }),
        h('p', {
          class: 'plain',
          text: '1934 年 10 月，中央红军从瑞金出发。你要带着这支部队，走过湘江、赤水、金沙江、大渡河、雪山和草地，一直走到会宁。',
        }),
        h('p', {
          class: 'plain',
          text: '每一幕做一次决策；决策会改变兵力、士气、体力、粮食和弹药，也会改变后面敌人的强弱。战斗里可以选强攻、稳守、迂回或撤退，还可以切阵型和编成。',
        }),
        h('p', {
          class: 'plain',
          text: '不用怕打输：这是原型，输一次也能从头再来。八关星级决定最后的评价。',
        }),
      );
      const go = h(
        'button',
        { type: 'button', class: 'cta' },
        h('span', { text: '开始长征' }),
        h('small', { text: 'Esc 关闭 · 1-4 快捷选择' }),
      );
      on(go, 'click', () => {
        api.guideDone();
        closeModal();
      });
      sheet.append(h('div', { class: 'foot', style: 'margin-top:18px' }, go));
      return;
    }

    if (modal === 'help') {
      sheet.append(
        h('h2', { text: '玩法说明' }),
        h('p', {
          class: 'plain',
          text: '你要带着部队从瑞金走到会宁。每一幕做一次决策，决策会改变兵力、士气、体力、粮食和弹药，也会改变后面战斗的敌军规模。',
        }),
        h('h3', { text: '五种资源' }),
        h('p', {
          class: 'plain',
          text: '兵力决定能不能打；士气低于 30 攻击力下降；体力低于 20 攻击力下降；粮食为 0 每回合掉士气和兵力；弹药决定能不能强攻。',
        }),
        h('h3', { text: '战斗' }),
        h('p', {
          class: 'plain',
          text: '强攻杀伤高、耗弹药；稳守减伤但打得慢；迂回减伤最多、耗体力粮食；撤退保命，但掉士气兵力。地形会影响攻防，河流、隘口守方占优。',
        }),
        h('h3', { text: '阵型与编成' }),
        h('p', {
          class: 'plain',
          text: '锋矢攻强守弱，雁行攻守均衡（山地隘口更耐打），方圆守强攻弱。编成决定前卫、本队、后卫的比例：前卫多则攻击强，后卫多则伤亡小。',
        }),
        h('h3', { text: '星级' }),
        h('p', {
          class: 'plain',
          text: '每关按保存率评星（九成以上三星），士气涣散或没完成本关目标会扣星。八关星数决定最终评价。',
        }),
        h('h3', { text: '快捷键' }),
        h('p', { class: 'plain', text: '1、2、3、4 选择对应选项或战斗行动；Esc 关闭弹层。' }),
      );
    }

    if (modal === 'settings') {
      sheet.append(h('h2', { text: '设置' }));
      const row = h(
        'div',
        { class: 'row' },
        h('span', { text: '难度' }),
        h('span', { class: 'hint', text: '改变后从重开的本局生效' }),
      );
      sheet.append(row);
      const pills = h('div', { class: 'pills' });
      for (const key of ['easy', 'normal', 'hard'] as Difficulty[]) {
        const d = DIFFICULTY[key];
        const b = h('button', {
          type: 'button',
          class: `pill${s.diff === key ? ' on' : ''}`,
          text: d.label,
          title: d.note,
        });
        on(b, 'click', () => api.setDiff(key));
        pills.append(b);
      }
      sheet.append(pills);

      const cfg = api.settings();
      const out = h('output', { text: `${cfg.volume}%` });
      const range = h('input', {
        type: 'range',
        min: '0',
        max: '100',
        step: '5',
        value: String(cfg.volume),
        'aria-label': '音量',
      });
      const muteBtn = h('button', {
        type: 'button',
        class: `switch${api.settings().muted ? '' : ' on'}`,
        text: api.settings().muted ? '关' : '开',
        title: '音效开关',
      });
      const syncMuteBtn = (): void => {
        muteBtn.textContent = api.settings().muted ? '关' : '开';
        muteBtn.classList.toggle('on', !api.settings().muted);
      };
      on(range, 'input', () => {
        const v = Number(range.value);
        out.textContent = `${v}%`;
        api.setSettings({ volume: v });
        syncMuteBtn();
      });
      on(muteBtn, 'click', () => {
        api.setSettings({ muted: !api.settings().muted });
        syncMuteBtn();
      });
      sheet.append(
        h('h3', { text: '声音' }),
        h('div', { class: 'slider' }, h('span', { text: '音量' }), range, out),
        h('div', { class: 'row' }, h('span', { text: '音效' }), muteBtn),
      );
      sheet.append(
        h('p', { class: 'hint', text: '音效由程序现场合成，没有音频文件；音量与音效开关立即生效。' }),
      );

      sheet.append(h('h3', { text: '显示' }));
      const scalePills = h('div', { class: 'pills' });
      for (const opt of UI_SCALES) {
        const b = h('button', {
          type: 'button',
          class: `pill${api.settings().uiScale === opt.id ? ' on' : ''}`,
          text: opt.label,
          title: opt.note,
        });
        on(b, 'click', () => {
          api.setSettings({ uiScale: opt.id });
          for (const other of scalePills.children) other.classList.remove('on');
          b.classList.add('on');
        });
        scalePills.append(b);
      }
      sheet.append(scalePills);

      sheet.append(
        h('h3', { text: '行军与补给' }),
        h('p', {
          class: 'plain',
          text: `每关之间自动行进：${fxText(MARCH_FX, s.diff)}，随后补给 ${fxText(RESUPPLY_FX, s.diff)}。`,
        }),
        h('h3', { text: '存档' }),
        h('p', { class: 'plain', text: '每次决策、每个战斗回合都会自动存档。读档会回到上次存档的进度。' }),
      );
      const clearBtn = h('button', { type: 'button', class: 'pill', text: '清空存档并重开' });
      on(clearBtn, 'click', () => {
        api.reset();
        closeModal();
      });
      sheet.append(h('div', { class: 'foot' }, clearBtn));
      sheet.append(
        h('p', {
          class: 'hint',
          text: `版本 v0.7.0（存档格式 v${VERSION}）· TypeScript + Vite · 关卡数据可配置`,
        }),
      );
    }

    const closeBtn = h('button', { type: 'button', class: 'pill', text: '关闭' });
    on(closeBtn, 'click', closeModal);
    sheet.append(h('div', { class: 'foot' }, closeBtn));
  }

  function update(s: GameState): void {
    state = s;
    lastState = s;
    renderHeader(s);
    renderRes(s);
    if (route) route.update(s);
    else renderMap(mapSvg, s);
    renderStage(stage, s, stageApi);
    renderLog(s);
    if (modal) renderModal();
  }

  return {
    update,
    showGuide: () => openModal('guide'),
    hint: (text: string) => {
      saveHint.textContent = text;
      window.setTimeout(() => {
        saveHint.textContent = '进度已自动存档';
      }, 2200);
    },
  };
}
