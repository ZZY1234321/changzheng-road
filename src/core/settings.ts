/** 本地设置（音量、静音、界面缩放）：纯数据 + 容错解析，方便单测。 */
import type { Storage } from './save';

export const SETTINGS_KEY = 'changzheng-settings';

export type UiScale = 'compact' | 'normal' | 'comfy';

export interface ScaleOption {
  id: UiScale;
  label: string;
  zoom: number;
  note: string;
}

/** 界面缩放三档，zoom 直接写在容器上，等价于浏览器缩放 */
export const UI_SCALES: ScaleOption[] = [
  { id: 'compact', label: '紧凑', zoom: 0.92, note: '一屏装下更多内容' },
  { id: 'normal', label: '标准', zoom: 1, note: '默认大小' },
  { id: 'comfy', label: '宽松', zoom: 1.08, note: '字更大，适合投屏' },
];

export interface Settings {
  /** 0～100，0 等于静音 */
  volume: number;
  muted: boolean;
  uiScale: UiScale;
}

export const DEFAULT_SETTINGS: Settings = { volume: 60, muted: false, uiScale: 'normal' };

export function clampVolume(value: unknown): number {
  if (value === null || value === undefined) return DEFAULT_SETTINGS.volume;
  if (typeof value === 'string' && value.trim() === '') return DEFAULT_SETTINGS.volume;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.volume;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export function isUiScale(value: unknown): value is UiScale {
  return UI_SCALES.some((s) => s.id === value);
}

export function zoomOf(scale: UiScale): number {
  return UI_SCALES.find((s) => s.id === scale)?.zoom ?? 1;
}

/** 坏数据、缺字段、类型不对都回落到默认值，不抛异常 */
export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  if (!data || typeof data !== 'object') return { ...DEFAULT_SETTINGS };
  const o = data as Record<string, unknown>;
  return {
    volume: o.volume === undefined ? DEFAULT_SETTINGS.volume : clampVolume(o.volume),
    muted: typeof o.muted === 'boolean' ? o.muted : DEFAULT_SETTINGS.muted,
    uiScale: isUiScale(o.uiScale) ? o.uiScale : DEFAULT_SETTINGS.uiScale,
  };
}

export function serializeSettings(s: Settings): string {
  return JSON.stringify({ volume: clampVolume(s.volume), muted: s.muted, uiScale: s.uiScale });
}

export function loadSettings(storage: Storage): Settings {
  return parseSettings(storage.get(SETTINGS_KEY));
}

export function saveSettings(storage: Storage, s: Settings): void {
  storage.set(SETTINGS_KEY, serializeSettings(s));
}
