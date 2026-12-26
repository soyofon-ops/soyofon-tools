import { readPlan } from '../plan';
import type { JobData, Now } from '../types';
import { meleeRole, status } from './roles';

/** 69 GCDs: 彼岸花 every minute, 天道 with every 明鏡止水. */
const plan = `
  gekko, kasha, yukikaze ikishoten zanshin, tmidare senei, tkset meikyo, gekko
  higanbana, gekko shinten, kasha, ogi shoha, kogi, gyofu
  yukikaze, tmidare, tkset, gyofu, yukikaze, gyofu shinten
  jinpu, gekko, gyofu, shifu shinten, kasha, midare
  kset meikyo, gekko, kasha shinten, yukikaze, tmidare shoha, tkset
  gyofu shinten, yukikaze senei, gyofu, jinpu, higanbana, gyofu
  yukikaze, gyofu shinten, shifu, kasha, gyofu, jinpu shinten
  gekko, midare, kset, gyofu, yukikaze shinten, gyofu
  shifu shinten, kasha, gyofu, jinpu, gekko shinten, midare shoha
  kset meikyo, gekko, kasha shinten, yukikaze, tmidare ikishoten, tkset zanshin senei
  ogi, kogi, gyofu, yukikaze shinten, higanbana shoha, gyofu
  yukikaze shinten, gyofu, jinpu
`;

const SEN = ['snow', 'moon', 'flower'];
const sen = (g: Now) => SEN.filter((x) => g.n(x)).length;
/** 居合術 become what the number of 閃 makes them, and take them all. */
const draw = (gives?: string) => (g: Now) => { for (const x of SEN) g.set(x, 0); if (gives) { for (const x of ['setR', 'gokenR', 'tsetR', 'tgokenR']) g.set(x, 0); g.set(gives, 1); } };
const iai = (n: number) => ({ free: true, cast: 1.3, gain: { press: 1 }, when: (g: Now) => (sen(g) === n ? null : `要剛好 ${n} 道閃，現在有 ${sen(g)} 道`), effect: draw(), note: `要 ${n} 道閃` });

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/samurai/
 * 明鏡止水 is used 8 s before the pull, as most groups do.
 */
export const samurai: JobData = {
  id: 'samurai', name: '武士', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  dotsName: '閃', prepull: [{ id: 'meikyo', ago: 8 }],
  gauges: {
    snow: { name: '雪之閃', unit: '道', max: 1, tone: 'cool' }, moon: { name: '月之閃', unit: '道', max: 1, tone: 'cool' }, flower: { name: '花之閃', unit: '道', max: 1, tone: 'cool' },
    press: { name: '劍壓', unit: '階', max: 3, tone: 'warm' },
    kenki: { name: '劍氣', unit: '點', max: 100, tone: 'cool' },
    fugetsu: status('風月', 40), fuka: status('風花', 40, 1, { haste: 0.13 }), meikyo: status('明鏡止水', 20, 3), tendo: status('天道', 30),
    setR: status('回返雪月花', 30), gokenR: status('回返五劍', 30), tsetR: status('天道回返雪月花', 30), tgokenR: status('天道回返五劍', 30),
    ogiR: status('奧義斬浪預備', 30), kogiR: status('回返斬浪', 30), zanshinR: status('殘心預備', 30),
  },
  skills: {
    gyofu: { name: '曉風', en: 'Gyofu', cn: '晓风', mark: '曉', kind: 'gcd', tone: 'main', gain: { kenki: 5 } },
    jinpu: { name: '陣風', en: 'Jinpu', cn: '阵风', mark: '陣', kind: 'gcd', tone: 'main', after: ['gyofu'], skip: ['meikyo'], gain: { kenki: 5, fugetsu: 1 } },
    shifu: { name: '士風', en: 'Shifu', cn: '士风', mark: '士', kind: 'gcd', tone: 'main', after: ['gyofu'], skip: ['meikyo'], gain: { kenki: 5, fuka: 1 } },
    gekko: { name: '月光', en: 'Gekko', cn: '月光', mark: '月', kind: 'gcd', tone: 'main', after: ['jinpu'], skip: ['meikyo'], skipGain: { fugetsu: 1 }, gain: { kenki: 10, moon: 1 }, note: '背面' },
    kasha: { name: '花車', en: 'Kasha', cn: '花车', mark: '車', kind: 'gcd', tone: 'main', after: ['shifu'], skip: ['meikyo'], skipGain: { fuka: 1 }, gain: { kenki: 10, flower: 1 }, note: '側面' },
    yukikaze: { name: '雪風', en: 'Yukikaze', cn: '雪风', mark: '雪', kind: 'gcd', tone: 'main', after: ['gyofu'], skip: ['meikyo'], gain: { kenki: 15, snow: 1 } },
    higanbana: { name: '彼岸花', en: 'Higanbana', cn: '彼岸花', mark: '彼', kind: 'gcd', tone: 'second', ...iai(1), lasts: 60 },
    midare: { name: '紛亂雪月花', en: 'Midare Setsugekka', cn: '纷乱雪月花', mark: '紛', kind: 'gcd', tone: 'second', ...iai(3), without: ['tendo'], effect: draw('setR') },
    tmidare: { name: '天道雪月花', en: 'Tendo Setsugekka', cn: '天道雪月花', mark: '天', kind: 'gcd', tone: 'second', ...iai(3), cost: { tendo: 1 }, effect: draw('tsetR') },
    kset: { name: '回返雪月花', en: 'Kaeshi: Setsugekka', cn: '回返雪月花', mark: '返', kind: 'gcd', tone: 'second', free: true, cost: { setR: 1 }, note: '紛亂雪月花之後' },
    tkset: { name: '天道回返雪月花', en: 'Tendo Kaeshi Setsugekka', cn: '天道回返雪月花', mark: '還', kind: 'gcd', tone: 'second', free: true, cost: { tsetR: 1 }, note: '天道雪月花之後' },
    ogi: { name: '奧義斬浪', en: 'Ogi Namikiri', cn: '奥义斩浪', mark: '奧', kind: 'gcd', tone: 'third', free: true, cast: 1.3, cost: { ogiR: 1 }, gain: { press: 1, kogiR: 1 } },
    kogi: { name: '回返斬浪', en: 'Kaeshi: Namikiri', cn: '回返斩浪', mark: '浪', kind: 'gcd', tone: 'third', free: true, cost: { kogiR: 1 } },
    fuko: { name: '風光', en: 'Fuko', cn: '风光', mark: '光', kind: 'gcd', tone: 'main', gain: { kenki: 10 } },
    mangetsu: { name: '滿月', en: 'Mangetsu', cn: '满月', mark: '滿', kind: 'gcd', tone: 'main', after: ['fuko'], skip: ['meikyo'], gain: { kenki: 10, moon: 1, fugetsu: 1 } },
    oka: { name: '櫻花', en: 'Oka', cn: '樱花', mark: '櫻', kind: 'gcd', tone: 'main', after: ['fuko'], skip: ['meikyo'], gain: { kenki: 10, flower: 1, fuka: 1 } },
    tenka: { name: '天下五劍', en: 'Tenka Goken', cn: '天下五剑', mark: '五', kind: 'gcd', tone: 'second', ...iai(2), without: ['tendo'], effect: draw('gokenR') },
    ttenka: { name: '天道五劍', en: 'Tendo Goken', cn: '天道五剑', mark: '道', kind: 'gcd', tone: 'second', ...iai(2), cost: { tendo: 1 }, effect: draw('tgokenR') },
    kgoken: { name: '回返五劍', en: 'Kaeshi: Goken', cn: '回返五剑', mark: '回', kind: 'gcd', tone: 'second', free: true, cost: { gokenR: 1 }, note: '天下五劍之後' },
    tkgoken: { name: '天道回返五劍', en: 'Tendo Kaeshi Goken', cn: '天道回返五剑', mark: '復', kind: 'gcd', tone: 'second', free: true, cost: { tgokenR: 1 }, note: '天道五劍之後' },
    enpi: { name: '燕飛', en: 'Enpi', cn: '燕飞', mark: '燕', kind: 'gcd', tone: 'main', free: true, gain: { kenki: 10 } },

    meikyo: { name: '明鏡止水', en: 'Meikyo Shisui', cn: '明镜止水', mark: '鏡', kind: 'ability', recast: 55, charges: 2, lasts: 20, buff: true, gain: { meikyo: 3, tendo: 1 } },
    ikishoten: { name: '意氣衝天', en: 'Ikishoten', cn: '意气冲天', mark: '衝', kind: 'ability', recast: 120, gain: { kenki: 50, ogiR: 1, zanshinR: 1 } },
    shinten: { name: '必殺劍・震天', en: 'Hissatsu: Shinten', cn: '必杀剑・震天', mark: '震', kind: 'ability', recast: 1, cost: { kenki: 25 } },
    senei: { name: '必殺劍・閃影', en: 'Hissatsu: Senei', cn: '必杀剑・闪影', mark: '影', kind: 'ability', recast: 60, cost: { kenki: 25 } },
    guren: { name: '必殺劍・紅蓮', en: 'Hissatsu: Guren', cn: '必杀剑・红莲', mark: '蓮', kind: 'ability', recast: 60, pool: 'senei', cost: { kenki: 25 } },
    zanshin: { name: '殘心', en: 'Zanshin', cn: '残心', mark: '心', kind: 'ability', recast: 1, cost: { kenki: 50, zanshinR: 1 } },
    shoha: { name: '照破', en: 'Shoha', cn: '照破', mark: '照', kind: 'ability', recast: 15, cost: { press: 3 } },
    kyuten: { name: '必殺劍・九天', en: 'Hissatsu: Kyuten', cn: '必杀剑・九天', mark: '九', kind: 'ability', recast: 1, pool: 'shinten', cost: { kenki: 25 } },
    hagakure: { name: '葉隠', en: 'Hagakure', cn: '叶隠', mark: '葉', kind: 'ability', recast: 5, when: (g) => (sen(g) ? null : '要有閃才能用'), effect: (g) => { g.add('kenki', 10 * sen(g)); for (const x of SEN) g.set(x, 0); }, note: '每道閃換 10 點劍氣' },
    gyoten: { name: '必殺劍・曉天', en: 'Hissatsu: Gyoten', cn: '必杀剑・晓天', mark: '進', kind: 'ability', recast: 5, cost: { kenki: 10 } },
    yaten: { name: '必殺劍・夜天', en: 'Hissatsu: Yaten', cn: '必杀剑・夜天', mark: '夜', kind: 'ability', recast: 10, cost: { kenki: 10 } },
    tengentsu: { name: '天眼通', en: 'Tengentsu', cn: '天眼通', mark: '眼', kind: 'ability', recast: 15, lasts: 4 },
    ...meleeRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [15, 42], hits: [], steps: readPlan(plan) },
};
