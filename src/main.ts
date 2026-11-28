/** 入口：装配引擎、存档与界面，并处理键盘快捷键。 */
import { SAVE_KEY } from './core/config';
import {
  chooseOption,
  createGame,
  levelOf,
  nextLevel,
  resolveBattleAction,
  setComp,
  setFormation,
} from './core/engine';
import { BrowserStorage, deserialize, serialize } from './core/save';
import { BATTLE_ACTIONS } from './core/config';
import { canAfford } from './core/resources';
import type { BattleActionId, Composition, Difficulty, FormationId, GameState } from './core/types';
import { loadSettings, saveSettings, zoomOf, type Settings } from './core/settings';
import { createAudio, type Sfx } from './ui/audio';
import { mount } from './ui/shell';
import { selfTest } from './selftest';

const storage = new BrowserStorage();
let settings: Settings = loadSettings(storage);
const GUIDE_KEY = 'changzheng-guide-seen';
const params = new URLSearchParams(location.search);
const TEST_MODE = params.has('selftest');

function loadSaved(): GameState | null {
  return deserialize(storage.get(SAVE_KEY));
}

let state: GameState = loadSaved() ?? createGame('normal');

function persist(): void {
  if (TEST_MODE) return;
  storage.set(SAVE_KEY, serialize(state));
}

const app = document.getElementById('app');
if (!app) throw new Error('缺少 #app 容器');

const audio = createAudio(() => settings);

/** 界面缩放走 CSS zoom，等价于浏览器缩放，不会撑出横向滚动条 */
function applySettings(): void {
  app!.style.zoom = String(zoomOf(settings.uiScale));
}
applySettings();

function readGuideSeen(): boolean {
  try {
    return localStorage.getItem(GUIDE_KEY) === '1';
  } catch {
    return false;
  }
}

const shell = mount(app, {
  choose(i: number) {
    commit(chooseOption(state, i));
  },
  battle(a: BattleActionId) {
    commit(resolveBattleAction(state, a));
  },
  formation(f: FormationId) {
    state = setFormation(state, f);
    shell.update(state);
  },
  comp(c: Composition) {
    state = setComp(state, c);
    shell.update(state);
  },
  next() {
    commit(nextLevel(state));
  },
  restart() {
    state = createGame(state.diff);
    persist();
    shell.update(state);
  },
  save() {
    persist();
    shell.hint('已存档');
  },
  load() {
    const s = loadSaved();
    if (!s) {
      shell.hint('没有可用的存档');
      return;
    }
    state = s;
    shell.update(state);
    shell.hint('已读档');
  },
  setDiff(d: Difficulty) {
    state = { ...state, diff: d };
    persist();
    shell.update(state);
    shell.hint(`难度已切换为${d === 'easy' ? '从容' : d === 'hard' ? '艰难' : '标准'}`);
  },
  guideDone() {
    try {
      localStorage.setItem(GUIDE_KEY, '1');
    } catch {
      /* 隐私模式下忽略 */
    }
  },
  reset() {
    storage.remove(SAVE_KEY);
    state = createGame(state.diff);
    shell.update(state);
  },
  settings: () => settings,
  setSettings(patch: Partial<Settings>) {
    settings = { ...settings, ...patch };
    saveSettings(storage, settings);
    applySettings();
  },
});

/** 根据前后状态的差异决定放哪一声，避免每次点击都响 */
function sfxFor(prev: GameState, next: GameState): Sfx | null {
  if (next.phase === 'result' && prev.phase !== 'result') return 'win';
  if (next.phase === 'battle' && (next.battle?.round ?? 0) > (prev.battle?.round ?? 0)) return 'hit';
  if (next.scene !== prev.scene || next.level !== prev.level || next.phase !== prev.phase) return 'click';
  return null;
}

function commit(next: GameState, save = true): void {
  const prev = state;
  state = next;
  if (save) persist();
  shell.update(state);
  const sfx = sfxFor(prev, next);
  if (sfx) audio.play(sfx);
}

// 键盘：1-4 选项 / 战斗行动，Esc 关弹层
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    const overlay = document.querySelector<HTMLElement>('.overlay');
    if (overlay && !overlay.classList.contains('hidden')) {
      overlay.classList.add('hidden');
      ev.preventDefault();
    }
    return;
  }
  if (!/^[1-4]$/.test(ev.key)) return;
  if (state.phase !== 'scene' && state.phase !== 'event' && state.phase !== 'battle') return;
  const idx = Number(ev.key) - 1;
  const buttons = document.querySelectorAll<HTMLButtonElement>('.stage .choice');
  const btn = buttons[idx];
  if (btn && !btn.disabled) {
    btn.click();
    ev.preventDefault();
  }
});

shell.update(state);

// 首次进入给一个简短引导
const seenGuide = readGuideSeen();

if (!TEST_MODE) {
  if (!seenGuide) shell.showGuide();
  // 自动存档提示
  window.setInterval(() => {
    persist();
  }, 20000);
}

if (TEST_MODE) {
  const policy = params.get('policy') === 'smart' ? 'smart' : 'greedy';
  const diffParam = params.get('diff');
  const diff: Difficulty = diffParam === 'easy' || diffParam === 'hard' ? diffParam : 'normal';
  const out = selfTest(policy, 20261128, diff);
  const box = document.createElement('pre');
  box.id = 'selftest';
  box.textContent = JSON.stringify(out, null, 2);
  document.body.append(box);
  console.log(JSON.stringify(out));
}

// 供调试与自动化测试使用
declare global {
  interface Window {
    __CZ__: {
      get: () => GameState;
      level: typeof levelOf;
      actions: typeof BATTLE_ACTIONS;
      afford: typeof canAfford;
    };
  }
}
window.__CZ__ = { get: () => state, level: levelOf, actions: BATTLE_ACTIONS, afford: canAfford };
