/** 存档：序列化、版本迁移与容错解析。不直接依赖 localStorage，便于测试。 */
import { VERSION } from './config';
import type { GameState } from './types';

export interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** 浏览器实现；无 localStorage（如隐私模式）时降级为内存 */
export class BrowserStorage implements Storage {
  private mem = new Map<string, string>();
  private get store(): globalThis.Storage | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      return null;
    }
  }
  get(key: string): string | null {
    const s = this.store;
    if (!s) return this.mem.get(key) ?? null;
    try {
      return s.getItem(key);
    } catch {
      return this.mem.get(key) ?? null;
    }
  }
  set(key: string, value: string): void {
    this.mem.set(key, value);
    const s = this.store;
    if (!s) return;
    try {
      s.setItem(key, value);
    } catch {
      /* 配额满或被禁用，保留内存副本 */
    }
  }
  remove(key: string): void {
    this.mem.delete(key);
    const s = this.store;
    try {
      s?.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 轻量校验：坏档宁可当没存档，也不要让界面崩在半途 */
export function isValidState(v: unknown): v is GameState {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  if (!isNum(s.level) || !isNum(s.scene) || !isNum(s.steps)) return false;
  if (typeof s.phase !== 'string') return false;
  const res = s.res as Record<string, unknown> | undefined;
  if (!res || !['troops', 'morale', 'stamina', 'food', 'ammo'].every((k) => isNum(res[k]))) return false;
  if (!Array.isArray(s.stars) || !Array.isArray(s.achv)) return false;
  return true;
}

/** v1～v3 的旧档补字段；结构不兼容则返回 null */
export function migrate(raw: Record<string, unknown>): GameState | null {
  if (!isNum(raw.version)) return null;
  const s = { ...raw } as Record<string, unknown>;
  const version = raw.version;
  const fill = (k: string, v: unknown): void => {
    if (s[k] === undefined || s[k] === null) s[k] = v;
  };
  fill('formation', 'echelon');
  fill('comp', { front: 30, rear: 20 });
  fill('usedFormations', ['echelon']);
  fill('eventsSeen', []);
  fill(
    'ratios',
    (s.stars as unknown[]).map((v) => (v === null ? null : 0.8)),
  );
  fill('wikiTotal', 9);
  fill('eventsTotal', 8);
  fill('minTroops', (s.res as GameState['res']).troops);
  fill('battleRoundsMax', 0);
  fill('escortHp', 100);
  fill('battles', 0);
  fill('eventFired', true);
  fill('pendingEvent', null);
  void version;
  s.version = VERSION;
  return isValidState(s) ? (s as unknown as GameState) : null;
}

export function deserialize(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return null;
    return migrate(data);
  } catch {
    return null;
  }
}
