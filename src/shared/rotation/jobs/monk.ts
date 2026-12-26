import { readPlan } from '../plan';
import type { JobData, Now } from '../types';
import { meleeRole, status } from './roles';

/** 75 GCDs: one of each 必殺技 in turn, 鬥氣 at a usual rate. */
const plan = `
  boot pb, leap chakra, boot rof, leap brotherhood, elixir row, boot pb
  leap chakra, twin, demolish, phoenix chakra, boot, fire
  leap chakra, rising, pounce, boot, twin, pounce chakra
  leap, rising, demolish, boot, twin, pounce chakra
  leap, rising, pounce, boot, twin, demolish chakra
  leap, rising, pounce rof, boot pb, leap, boot chakra
  leap, phantom, boot, fire, leap, twin chakra
  pounce, boot, rising, demolish, leap, twin chakra
  pounce, boot row, wind, rising, pounce, leap chakra
  twin, demolish, boot, rising, pounce, leap chakra
  twin, pounce, boot rof, fire brotherhood, leap pb, boot chakra
  leap, boot, elixir chakra, leap pb, boot, rising chakra
  demolish, phoenix, leap
`;

const free = ['pb', 'formless'];
const opos = ['boot', 'leap', 'destroyer'];
const raptors = ['twin', 'rising', 'four'];
const kinds = (g: Now) => ['bo', 'br', 'bc'].filter((x) => g.n(x)).length;
/** Which one it becomes: by the number of different 脈輪, and another one with both 鬥氣. */
const blitz = (n: number) => (g: Now) => (g.n('lunar') && g.n('solar') ? '會變成夢幻鬥舞' : g.n('beast') === 3 && kinds(g) !== n ? ['', '要 3 個同樣的脈輪', '要剛好 2 種脈輪', '要 3 種不同的脈輪'][n]! : null);
const after = (gives?: string) => (g: Now) => { for (const x of ['bo', 'br', 'bc']) g.set(x, 0); if (gives) g.set(gives, 1); g.set('formless', 1); };

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/monk/
 * The page gives the recast with the level 76 trait in it, 2.00 s. 鬥氣 comes from critical hits, which a plan cannot know.
 * A form lasts long enough for anything between two skills of it, so a form is taken as "after one of these".
 * A fight starts with 無相身形 from 演武.
 */
export const monk: JobData = {
  id: 'monk', name: '武僧', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  base: 2, dotsName: '功力',
  gauges: {
    opo: { name: '魔猿功力', unit: '層', max: 1, tone: 'cool', quiet: true }, raptor: { name: '盜龍功力', unit: '層', max: 1, tone: 'cool', quiet: true }, coeurl: { name: '猛虎功力', unit: '層', max: 2, tone: 'cool', quiet: true },
    beast: { name: '脈輪', unit: '個', max: 3, tone: 'warm' },
    pb: status('震腳', 20, 3), formless: status('無相身形', 30, 1, { start: 1 }), bo: status('魔猿脈輪', 0, 3), br: status('盜龍脈輪', 0, 3), bc: status('猛虎脈輪', 0, 3),
    lunar: status('太陰鬥氣'), solar: status('太陽鬥氣'), fireR: status('乾坤鬥氣彈預備', 20), windR: status('絕空拳預備', 15), earthR: status('金剛周天預備', 30),
  },
  skills: {
    boot: { name: '雙龍腳', en: 'Dragon Kick', cn: '双龙脚', mark: '雙', kind: 'gcd', tone: 'main', skip: free, eats: { pb: { beast: 1, bo: 1 } }, gain: { opo: 1 } },
    leap: { name: '猿舞連擊', en: 'Leaping Opo', cn: '猿舞连击', mark: '猿', kind: 'gcd', tone: 'main', skip: free, eats: { pb: { beast: 1, bo: 1 }, opo: {} } },
    twin: { name: '雙掌打', en: 'Twin Snakes', cn: '双掌打', mark: '掌', kind: 'gcd', tone: 'second', after: opos, skip: free, eats: { pb: { beast: 1, br: 1 } }, gain: { raptor: 1 } },
    rising: { name: '龍顎正拳', en: 'Rising Raptor', cn: '龙颚正拳', mark: '龍', kind: 'gcd', tone: 'second', after: opos, skip: free, eats: { pb: { beast: 1, br: 1 }, raptor: {} } },
    demolish: { name: '破碎拳', en: 'Demolish', cn: '破碎拳', mark: '破', kind: 'gcd', tone: 'third', after: raptors, skip: free, eats: { pb: { beast: 1, bc: 1 } }, gain: { coeurl: 2 } },
    pounce: { name: '虎襲崩拳', en: 'Pouncing Coeurl', cn: '虎袭崩拳', mark: '虎', kind: 'gcd', tone: 'third', after: raptors, skip: free, eats: { pb: { beast: 1, bc: 1 }, coeurl: {} } },
    elixir: { name: '真空波', en: 'Elixir Burst', cn: '真空波', mark: '空', kind: 'gcd', tone: 'second', free: true, cost: { beast: 3 }, when: blitz(1), effect: after('lunar'), note: '3 個同樣的，給太陰鬥氣' },
    celestial: { name: '翻天腳', en: 'Celestial Revolution', cn: '翻天脚', mark: '翻', kind: 'gcd', tone: 'second', free: true, cost: { beast: 3 }, when: blitz(2), effect: (g) => after(g.n('lunar') ? 'solar' : 'lunar')(g), note: '剛好 2 種' },
    phoenix: { name: '鳳凰舞', en: 'Rising Phoenix', cn: '凤凰舞', mark: '凰', kind: 'gcd', tone: 'second', free: true, cost: { beast: 3 }, when: blitz(3), effect: after('solar'), note: '3 種不同的，給太陽鬥氣' },
    phantom: { name: '夢幻鬥舞', en: 'Phantom Rush', cn: '梦幻斗舞', mark: '夢', kind: 'gcd', tone: 'second', free: true, cost: { beast: 3, lunar: 1, solar: 1 }, effect: after(), note: '哪 3 個都行' },
    wind: { name: '絕空拳', en: "Wind's Reply", cn: '绝空拳', mark: '絕', kind: 'gcd', tone: 'second', free: true, cost: { windR: 1 } },
    fire: { name: '乾坤鬥氣彈', en: "Fire's Reply", cn: '乾坤斗气弹', mark: '乾', kind: 'gcd', tone: 'second', free: true, cost: { fireR: 1 }, gain: { formless: 1 } },
    six: { name: '六合星導腳', en: 'Six-sided Star', cn: '六合星导脚', mark: '六', kind: 'gcd', tone: 'second', free: true, span: 4 },
    destroyer: { name: '破壞神腳', en: 'Shadow of the Destroyer', cn: '破坏神脚', mark: '壞', kind: 'gcd', tone: 'main', skip: free, eats: { pb: { beast: 1, bo: 1 } } },
    four: { name: '四面腳', en: 'Four-point Fury', cn: '四面脚', mark: '四', kind: 'gcd', tone: 'second', after: opos, skip: free, eats: { pb: { beast: 1, br: 1 } } },
    rock: { name: '地烈勁', en: 'Rockbreaker', cn: '地烈劲', mark: '烈', kind: 'gcd', tone: 'third', after: raptors, skip: free, eats: { pb: { beast: 1, bc: 1 } } },
    shift: { name: '演武', en: 'Form Shift', cn: '演武', mark: '演', kind: 'gcd', tone: 'third', free: true, gain: { formless: 1 } },

    pb: { name: '震腳', en: 'Perfect Balance', cn: '震脚', mark: '震', kind: 'ability', recast: 40, charges: 2, lasts: 20, buff: true, without: ['beast'], gain: { pb: 3 } },
    rof: { name: '紅蓮極意', en: 'Riddle of Fire', cn: '红莲极意', mark: '紅', kind: 'ability', recast: 60, lasts: 20, buff: true, gain: { fireR: 1 } },
    brotherhood: { name: '義結金蘭', en: 'Brotherhood', cn: '义结金兰', mark: '蘭', kind: 'ability', recast: 120, lasts: 20, buff: true },
    row: { name: '疾風極意', en: 'Riddle of Wind', cn: '疾风极意', mark: '疾', kind: 'ability', recast: 90, lasts: 15, buff: true, gain: { windR: 1 } },
    chakra: { name: '陰陽鬥氣斬', en: 'The Forbidden Chakra', cn: '阴阳斗气斩', mark: '陰', kind: 'ability', recast: 1, note: '鬥氣 5，暴擊才會累積' },
    enlightenment: { name: '萬象鬥氣圈', en: 'Enlightenment', cn: '万象斗气圈', mark: '萬', kind: 'ability', recast: 1, pool: 'chakra', note: '鬥氣 5，暴擊才會累積' },
    thunderclap: { name: '輕身步法', en: 'Thunderclap', cn: '轻身步法', mark: '輕', kind: 'ability', recast: 30, charges: 3 },
    mantra: { name: '真言', en: 'Mantra', cn: '真言', mark: '言', kind: 'ability', recast: 90, lasts: 15 },
    roe: { name: '金剛極意', en: 'Riddle of Earth', cn: '金刚极意', mark: '金', kind: 'ability', recast: 120, lasts: 10, gain: { earthR: 1 } },
    earth: { name: '金剛周天', en: "Earth's Reply", cn: '金刚周天', mark: '周', kind: 'ability', recast: 1, cost: { earthR: 1 }, note: '金剛極意期間要被打到才有' },
    ...meleeRole,
  },
  sample: { name: '木人兩分半', gcd: 2, loop: [12, 31], hits: [], steps: readPlan(plan) },
};
