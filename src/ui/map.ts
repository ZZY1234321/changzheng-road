/** 左侧路线图：8 个节点、已走过的实线、每关星级与终点会宁。 */
import { LEVELS } from '../data';
import type { GameState } from '../core/types';
import { clear, svg } from './dom';

const XS = [150, 74, 146, 78, 148, 76, 142, 108];

export function renderMap(root: SVGSVGElement, s: GameState): void {
  clear(root);
  const pos = LEVELS.map((_, i) => ({ x: XS[i] ?? 110, y: 34 + i * 58 }));
  const ended = s.phase === 'ending';

  for (let i = 0; i < pos.length - 1; i++) {
    const a = pos[i]!;
    const b = pos[i + 1]!;
    const passed = i + 1 < s.level || ended;
    root.appendChild(
      svg('line', {
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        stroke: passed ? '#8c1f1a' : '#d8c8ab',
        'stroke-width': 1.4,
        'stroke-dasharray': passed ? '0' : '3 3',
      }),
    );
  }

  LEVELS.forEach((lv, i) => {
    const p = pos[i]!;
    const done = i + 1 < s.level || ended;
    const cur = i + 1 === s.level && !ended;
    const g = svg('g');

    g.appendChild(
      svg('circle', {
        cx: p.x,
        cy: p.y,
        r: cur ? 13 : 10,
        fill: done ? '#8c1f1a' : cur ? '#fdf6e8' : '#efe3c8',
        stroke: cur || done ? '#8c1f1a' : '#d8c8ab',
        'stroke-width': cur ? 2.4 : 1.4,
      }),
    );

    g.appendChild(
      svg('text', {
        x: p.x,
        y: p.y + 3.4,
        'text-anchor': 'middle',
        'font-size': 9.5,
        fill: done ? '#fdf6e8' : cur ? '#8c1f1a' : '#a08a63',
      }),
    );
    (g.lastChild as SVGTextElement).textContent = done ? '✓' : String(i + 1);

    g.appendChild(
      svg('text', {
        x: 204,
        y: p.y + 3.4,
        'text-anchor': 'end',
        'font-size': 9,
        fill: cur ? '#8c1f1a' : '#5d4f3d',
      }),
    );
    (g.lastChild as SVGTextElement).textContent = lv.name;

    const star = s.stars[i];
    if (done && star) {
      g.appendChild(
        svg('text', {
          x: p.x,
          y: p.y + 22,
          'text-anchor': 'middle',
          'font-size': 9,
          fill: '#a8802a',
        }),
      );
      (g.lastChild as SVGTextElement).textContent = '★'.repeat(star);
    }
    root.appendChild(g);
  });

  const last = pos[pos.length - 1]!;
  root.appendChild(
    svg('line', {
      x1: last.x,
      y1: last.y + 12,
      x2: 110,
      y2: 486,
      stroke: ended ? '#8c1f1a' : '#d8c8ab',
      'stroke-width': 1.4,
      'stroke-dasharray': ended ? '0' : '3 3',
    }),
  );

  root.appendChild(
    svg('text', {
      x: 110,
      y: 498,
      'text-anchor': 'middle',
      'font-size': 10,
      fill: ended ? '#8c1f1a' : '#a08a63',
    }),
  );
  (root.lastChild as SVGTextElement).textContent = '★ 会宁会师 1936.10';
}
