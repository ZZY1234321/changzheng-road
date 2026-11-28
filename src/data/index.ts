/** 内容数据入口：JSON 只在这里被引入并断言类型，其他模块用结构化常量。 */
import eventsJson from './events.json';
import levelsJson from './levels.json';
import type { EventCard, Level } from '../core/types';

export const LEVELS = levelsJson as unknown as Level[];
export const EVENTS = eventsJson as unknown as EventCard[];

export const EVENT_BY_ID = new Map(EVENTS.map((e) => [e.id, e]));

/** 百科条目 = 每关一条 */
export const WIKI = LEVELS.map((l) => l.wiki);
export const WIKI_BY_ID = new Map(WIKI.map((w) => [w.id, w]));
export const WIKI_COUNT = WIKI.length;

export const FINALE = {
  title: '长征胜利 · 会宁会师',
  date: '1936 年 10 月',
  place: '甘肃 · 会宁',
  text:
    '1936 年 10 月，红一、红二、红四方面军在甘肃会宁、静宁将台堡会师，长征胜利结束。' +
    '两万五千里，翻过十八座大山，跨过二十四条大河。',
  wiki: {
    id: 'w9',
    title: '会宁会师',
    text:
      '1936 年 10 月，红二、红四方面军先后同红一方面军在甘肃会宁、静宁将台堡会师，' +
      '标志着长征胜利结束。中央红军长征历时一年，途经十一个省，行程二万五千里。',
  },
};
