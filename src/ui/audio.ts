/** 极简音效：全部用 WebAudio 现场合成，不引入音频文件，单文件版也不会变大。 */
import type { Settings } from '../core/settings';

export type Sfx = 'click' | 'hit' | 'win';

export interface Audio {
  play: (kind: Sfx) => void;
}

type Tone = {
  freq: number;
  dur: number;
  type: OscillatorType;
  gain: number;
  delay?: number;
  slideTo?: number;
};

const RECIPES: Record<Sfx, Tone[]> = {
  // 决策、切换选项：一记干脆的木鱼声
  click: [{ freq: 720, dur: 0.09, type: 'triangle', gain: 0.9, slideTo: 540 }],
  // 战斗回合：低沉的一击
  hit: [
    { freq: 170, dur: 0.16, type: 'square', gain: 0.6, slideTo: 90 },
    { freq: 90, dur: 0.2, type: 'sine', gain: 0.5 },
  ],
  // 过关：三连上行
  win: [
    { freq: 523, dur: 0.14, type: 'triangle', gain: 0.7 },
    { freq: 659, dur: 0.14, type: 'triangle', gain: 0.7, delay: 0.1 },
    { freq: 784, dur: 0.22, type: 'triangle', gain: 0.8, delay: 0.2 },
  ],
};

export function createAudio(settingsOf: () => Settings): Audio {
  let ctx: AudioContext | null = null;
  let broken = false;

  const context = (): AudioContext | null => {
    if (broken) return null;
    if (!ctx) {
      try {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) {
          broken = true;
          return null;
        }
        ctx = new Ctor();
      } catch {
        broken = true;
        return null;
      }
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  };

  const tone = (c: AudioContext, t: Tone, base: number): void => {
    const start = c.currentTime + (t.delay ?? 0);
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = t.type;
    osc.frequency.setValueAtTime(t.freq, start);
    if (t.slideTo) osc.frequency.exponentialRampToValueAtTime(t.slideTo, start + t.dur);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, base * t.gain), start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    osc.connect(amp).connect(c.destination);
    osc.start(start);
    osc.stop(start + t.dur + 0.02);
  };

  return {
    play(kind: Sfx) {
      const { volume, muted } = settingsOf();
      if (muted || volume <= 0) return;
      const c = context();
      if (!c) return;
      const base = (volume / 100) * 0.22;
      try {
        for (const t of RECIPES[kind]) tone(c, t, base);
      } catch {
        // 音频上下文被系统回收之类的小概率情况：静默失败，别影响玩法
      }
    },
  };
}
