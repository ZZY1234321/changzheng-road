import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  UI_SCALES,
  clampVolume,
  isUiScale,
  loadSettings,
  parseSettings,
  saveSettings,
  serializeSettings,
  zoomOf,
} from '../src/core/settings';
import type { Storage } from '../src/core/save';

function fakeStorage(seed: Record<string, string> = {}): Storage & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

describe('音量钳制', () => {
  it('把越界值收进 0～100', () => {
    expect(clampVolume(-20)).toBe(0);
    expect(clampVolume(260)).toBe(100);
    expect(clampVolume(37.6)).toBe(38);
  });

  it('数字字符串也认', () => {
    expect(clampVolume('45')).toBe(45);
    expect(clampVolume('88.2')).toBe(88);
  });

  it('非法值回落到默认音量', () => {
    expect(clampVolume(Number.NaN)).toBe(DEFAULT_SETTINGS.volume);
    expect(clampVolume('大声点')).toBe(DEFAULT_SETTINGS.volume);
    expect(clampVolume(undefined)).toBe(DEFAULT_SETTINGS.volume);
    expect(clampVolume(null)).toBe(DEFAULT_SETTINGS.volume);
  });
});

describe('设置解析', () => {
  it('空值、坏 JSON、非对象都回默认', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{oops')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('42')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS);
  });

  it('缺字段时逐项回默认', () => {
    expect(parseSettings('{}')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"volume":20}')).toEqual({ ...DEFAULT_SETTINGS, volume: 20 });
    expect(parseSettings('{"muted":true}')).toEqual({ ...DEFAULT_SETTINGS, muted: true });
  });

  it('类型不对的字段被忽略', () => {
    const s = parseSettings('{"volume":"吵","muted":"yes","uiScale":"huge"}');
    expect(s).toEqual(DEFAULT_SETTINGS);
  });

  it('合法字段原样保留，缩放值会校验', () => {
    expect(parseSettings('{"volume":90,"muted":true,"uiScale":"comfy"}')).toEqual({
      volume: 90,
      muted: true,
      uiScale: 'comfy',
    });
  });
});

describe('界面缩放', () => {
  it('三档缩放系数单调递增，标准为 1', () => {
    const zooms = UI_SCALES.map((s) => s.zoom);
    expect(zooms).toEqual([...zooms].sort((a, b) => a - b));
    expect(zoomOf('normal')).toBe(1);
    expect(zoomOf('compact')).toBeLessThan(1);
    expect(zoomOf('comfy')).toBeGreaterThan(1);
  });

  it('isUiScale 只认三档', () => {
    expect(isUiScale('comfy')).toBe(true);
    expect(isUiScale('normal')).toBe(true);
    expect(isUiScale('wide')).toBe(false);
    expect(isUiScale(null)).toBe(false);
  });
});

describe('读写设置', () => {
  it('序列化后再解析，值不变', () => {
    const s = { volume: 15, muted: true, uiScale: 'compact' as const };
    expect(parseSettings(serializeSettings(s))).toEqual(s);
  });

  it('写进去读出来一致，并落在约定的键上', () => {
    const storage = fakeStorage();
    saveSettings(storage, { volume: 35, muted: false, uiScale: 'comfy' });
    expect(storage.data.has(SETTINGS_KEY)).toBe(true);
    expect(loadSettings(storage)).toEqual({ volume: 35, muted: false, uiScale: 'comfy' });
  });

  it('没有存过时返回默认设置', () => {
    expect(loadSettings(fakeStorage())).toEqual(DEFAULT_SETTINGS);
  });
});
