/**
 * 左侧路线图（Phaser 3 渲染）。
 *
 * 一个 Scene 画完整条长征路线：未走的行程是虚线，走过的是实线，
 * 当前关卡带呼吸光圈，已通关的节点标星级，终点是会宁会师。
 * 拿不到 Canvas/WebGL 时由调用方退回 SVG 版本（map.ts）。
 */
import Phaser from 'phaser';
import { LEVELS } from '../data';
import type { GameState } from '../core/types';

/** 逻辑坐标（240×600）按 2 倍光栅化，缩放到卡片里时文字仍然清晰 */
const S = 2;
const W = 240;
const H = 600;
const XS = [160, 84, 156, 88, 158, 86, 152, 118];
const Y0 = 44;
const DY = 62;
const FIN_X = 120;
const FIN_Y = 540;
const LABEL_X = 226;

const COLOR = {
  ink: '#5d4f3d',
  red: '#8c1f1a',
  gold: '#a8802a',
  muted: '#8a7758',
};
const HEX = {
  red: 0x8c1f1a,
  line: 0xd8c8ab,
  paper: 0xfdf6e8,
  future: 0xefe3c8,
  ring: 0xd8c8ab,
};
const FONT = '"Songti SC", "STSong", "SimSun", serif';

const nodePos = (i: number): { x: number; y: number } => ({ x: XS[i] ?? 120, y: Y0 + i * DY });

class MapScene extends Phaser.Scene {
  /** 最近一次的状态，Scene 建好之前先存着 */
  static pending: GameState | null = null;
  static instance: MapScene | null = null;

  private layer!: Phaser.GameObjects.Graphics;
  private pulse?: Phaser.GameObjects.Arc;
  private pulseTween?: Phaser.Tweens.Tween;
  private texts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('route');
  }

  create(): void {
    MapScene.instance = this;
    this.layer = this.add.graphics();
    if (MapScene.pending) this.paint(MapScene.pending);
  }

  /** 按当前存档重画整张路线图 */
  paint(s: GameState): void {
    const ended = s.phase === 'ending';
    const cur = ended ? -1 : s.level - 1;
    const g = this.layer;
    g.clear();
    this.clearTexts();

    // 1. 行程线：走过的画实线，没走的画短虚线
    for (let i = 0; i < LEVELS.length - 1; i++) {
      const a = nodePos(i);
      const b = nodePos(i + 1);
      this.line(a.x, a.y, b.x, b.y, i + 1 < s.level || ended);
    }
    const last = nodePos(LEVELS.length - 1);
    const finY = FIN_Y - 16;
    this.line(last.x, last.y + 11, FIN_X, finY - 10, ended);

    // 2. 终点会宁
    g.fillStyle(ended ? HEX.red : HEX.paper, 1);
    g.fillCircle(FIN_X * S, finY * S, (ended ? 9 : 7) * S);
    g.lineStyle(1.4 * S, ended ? HEX.red : HEX.ring, 1);
    g.strokeCircle(FIN_X * S, finY * S, (ended ? 9 : 7) * S);
    this.text(FIN_X, finY, '★', { size: 9, color: ended ? '#fdf6e8' : COLOR.muted, origin: 0.5 });

    // 3. 关卡节点、名称与星级
    LEVELS.forEach((lv, i) => {
      const p = nodePos(i);
      const done = i + 1 < s.level || ended;
      const isCur = i === cur;
      const r = isCur ? 13 : 10;

      g.fillStyle(done ? HEX.red : isCur ? HEX.paper : HEX.future, 1);
      g.fillCircle(p.x * S, p.y * S, r * S);
      g.lineStyle((isCur ? 2.4 : 1.4) * S, done || isCur ? HEX.red : HEX.ring, 1);
      g.strokeCircle(p.x * S, p.y * S, r * S);

      this.text(p.x, p.y, done ? '✓' : String(i + 1), {
        size: 10,
        color: done ? '#fdf6e8' : isCur ? COLOR.red : COLOR.muted,
        origin: 0.5,
      });

      this.text(LABEL_X, p.y, lv.name, {
        size: 11,
        color: isCur ? COLOR.red : COLOR.ink,
        origin: [1, 0.5],
        bold: isCur,
      });

      const star = s.stars[i];
      if (done && star)
        this.text(p.x, p.y + 21, '★'.repeat(star), { size: 9, color: COLOR.gold, origin: 0.5 });
    });

    // 4. 当前节点的呼吸光圈
    this.pulse?.destroy();
    this.pulseTween?.remove();
    this.pulseTween = undefined;
    if (cur >= 0) {
      const p = nodePos(cur);
      this.pulse = this.add.circle(p.x * S, p.y * S, 13 * S).setStrokeStyle(1.4 * S, HEX.red, 0.9);
      this.pulse.setDepth(-1);
      this.pulseTween = this.tweens.add({
        targets: this.pulse,
        scale: { from: 1, to: 1.6 },
        alpha: { from: 0.6, to: 0 },
        duration: 1700,
        repeat: -1,
        ease: 'Sine.easeOut',
      });
    }

    // 5. 终点说明
    this.text(FIN_X, FIN_Y, '会宁会师', {
      size: ended ? 12 : 11,
      color: ended ? COLOR.red : COLOR.muted,
      origin: 0.5,
      bold: ended,
    });
    this.text(FIN_X, FIN_Y + 16, '1936.10', { size: 9, color: COLOR.muted, origin: 0.5 });
  }

  private line(x1: number, y1: number, x2: number, y2: number, passed: boolean): void {
    const g = this.layer;
    if (passed) {
      g.lineStyle(2.2 * S, HEX.red, 0.85);
      g.lineBetween(x1 * S, y1 * S, x2 * S, y2 * S);
      return;
    }
    const len = Math.hypot(x2 - x1, y2 - y1);
    const dash = 4;
    const gap = 4;
    const steps = Math.floor(len / (dash + gap));
    g.lineStyle(1.4 * S, HEX.line, 1);
    for (let k = 0; k <= steps; k++) {
      const t0 = (k * (dash + gap)) / len;
      const t1 = Math.min(1, (k * (dash + gap) + dash) / len);
      g.lineBetween(
        (x1 + (x2 - x1) * t0) * S,
        (y1 + (y2 - y1) * t0) * S,
        (x1 + (x2 - x1) * t1) * S,
        (y1 + (y2 - y1) * t1) * S,
      );
    }
  }

  private text(
    x: number,
    y: number,
    str: string,
    opt: { size: number; color: string; origin?: number | [number, number]; bold?: boolean },
  ): void {
    const t = this.add.text(x * S, y * S, str, {
      fontFamily: FONT,
      fontSize: `${opt.size * S}px`,
      color: opt.color,
      fontStyle: opt.bold ? 'bold' : 'normal',
    });
    const origin = opt.origin ?? 0;
    t.setOrigin(Array.isArray(origin) ? origin[0] : origin, Array.isArray(origin) ? origin[1] : origin);
    this.texts.push(t);
  }

  private clearTexts(): void {
    for (const t of this.texts) t.destroy();
    this.texts = [];
  }
}

export interface RouteMap {
  update(s: GameState): void;
  destroy(): void;
}

/**
 * 在 host 里启动 Phaser。启动失败（例如无 Canvas 的精简浏览器）时返回 null，
 * 由调用方退回 SVG 版本。
 */
export function createRouteMap(host: HTMLElement): RouteMap | null {
  try {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: W * S,
      height: H * S,
      transparent: true,
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [MapScene],
    });
    // 父容器尺寸可能晚于 boot 才确定（首屏布局、窗口缩放、侧栏折叠），
    // 尺寸一变就让 ScaleManager 重新适配，否则画布会停在 0×0
    const sync = (): void => {
      if (!game.isBooted || host.clientWidth <= 0 || host.clientHeight <= 0) return;
      try {
        game.scale.refresh();
      } catch {
        // 尺寸还没稳定时 Phaser 可能算不出缩放，下一帧 ResizeObserver 会再来一次
      }
    };
    requestAnimationFrame(sync);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync);
    observer?.observe(host);

    return {
      update(s: GameState) {
        MapScene.pending = s;
        MapScene.instance?.paint(s);
      },
      destroy() {
        observer?.disconnect();
        MapScene.instance = null;
        MapScene.pending = null;
        game.destroy(true);
      },
    };
  } catch (err) {
    console.warn('Phaser 初始化失败，改用 SVG 路线图', err);
    return null;
  }
}

export const MAP_SIZE = { W: W * S, H: H * S };
