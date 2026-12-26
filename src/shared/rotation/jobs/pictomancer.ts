import { readPlan } from '../plan';
import type { JobData, Now } from '../types';
import { casterRole, casterSpells, status } from './roles';

/** 54 GCDs: five 繪靈幻景 spent in every 星空構想. */
const plan = `
  red pommuse, wingmotif starry, prism wingmuse, green hammermuse, hammer1 subtractive moogle, hammer2
  hammer3, magenta, comet, cyan, rainbow, yellow
  weaponmotif, clawmotif clawmuse, mawmotif mawmuse, blue madeen, red, green
  blue subtractive, cyan, yellow, magenta, comet hammermuse, red
  green, pommotif, blue, hammer1, hammer2, hammer3 pommuse
  weaponmotif, red, green, blue subtractive, cyan, yellow
  comet, magenta, skymotif, wingmotif, holy, red wingmuse
  green hammermuse, blue starry, prism subtractive, comet moogle, cyan, yellow
  magenta, hammer1, hammer2, hammer3, holy, rainbow
`;

/** Colours use up 繪靈幻景, and are a quarter faster while there is some. */
const color = { eats: { hyper: {} }, hasteBy: { hyper: 0.25 } };
const plain = { ...color, without: ['sub'] };
const ANIMALS = ['絨球', '翅膀', '獸爪', '尖牙'];
/** The four animals come in turn. */
const motif = (at: number, id: string) => ({
  cast: 3, span: 4, without: ['pom', 'wing', 'claw', 'maw'], gain: { [id]: 1 },
  when: (g: Now) => (g.n('next') === at ? null : `還沒輪到，現在輪到${ANIMALS[g.n('next')]}`), effect: (g: Now) => { g.set('next', (at + 1) % 4); },
});

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/pictomancer/
 * 彩繪 take 3 s to cast and 4 s until the next in combat; the instant 1.5 s on the page is their value outside combat.
 * All three canvases are painted before the pull. 星空構想 is taken to be stood in.
 */
export const pictomancer: JobData = {
  id: 'pictomancer', name: '繪靈法師', mode: 'standard', source: '繁中服 7.3', gcdWord: '魔法',
  dotsName: '顏料',
  gauges: {
    paint: { name: '白色顏料', unit: '階', max: 5, tone: 'cool' }, hammer: { name: '重錘連擊', unit: '階', max: 3, lasts: 30, tone: 'warm' }, palette: { name: '調色值', unit: '點', max: 100, tone: 'cool' },
    hue: status('乙太色調', 30), hue2: status('乙太色調II', 30), sub: status('減色混合', 0, 3), mono: status('色調反轉'), subR: status('減色混合預備', 30),
    pom: status('絨球彩繪', 0, 1, { start: 1 }), wing: status('翅膀彩繪'), claw: status('獸爪彩繪'), maw: status('尖牙彩繪'), next: status('下一個動物', 0, 3, { start: 1 }), weapon: status('重錘彩繪', 0, 1, { start: 1 }), sky: status('星空彩繪', 0, 1, { start: 1 }),
    moogle: status('莫古利標識'), madeen: status('馬蒂恩標識'), hyper: status('繪靈幻景', 30, 5, { then: { brightR: 1 } }), brightR: status('彩虹點滴效果提高', 30), prismR: status('天星棱光預備', 20), brush2: status('重錘掠刷', 30), brush3: status('重錘拋光', 30), coat: status('坦培拉塗層', 10),
  },
  skills: {
    red: { name: '火焰之紅', en: 'Fire in Red', cn: '火焰之红', mark: '紅', kind: 'gcd', tone: 'main', cast: 1.5, ...plain, without: ['sub', 'hue', 'hue2'], gain: { hue: 1 } },
    green: { name: '勁風之綠', en: 'Aero in Green', cn: '劲风之绿', mark: '綠', kind: 'gcd', tone: 'main', cast: 1.5, ...plain, cost: { hue: 1 }, gain: { hue2: 1 } },
    blue: { name: '水花之藍', en: 'Water in Blue', cn: '水花之蓝', mark: '藍', kind: 'gcd', tone: 'main', cast: 1.5, ...plain, cost: { hue2: 1 }, gain: { palette: 25, paint: 1 } },
    cyan: { name: '暴雪之藍青', en: 'Blizzard in Cyan', cn: '暴雪之蓝青', mark: '青', kind: 'gcd', tone: 'second', cast: 2.3, span: 3.3, ...color, without: ['hue', 'hue2'], cost: { sub: 1 }, gain: { hue: 1 } },
    yellow: { name: '巨岩之純黃', en: 'Stone in Yellow', cn: '巨岩之纯黄', mark: '黃', kind: 'gcd', tone: 'second', cast: 2.3, span: 3.3, ...color, cost: { sub: 1, hue: 1 }, gain: { hue2: 1 } },
    magenta: { name: '雷電之品紅', en: 'Thunder in Magenta', cn: '雷电之品红', mark: '品', kind: 'gcd', tone: 'second', cast: 2.3, span: 3.3, ...color, cost: { sub: 1, hue2: 1 }, gain: { paint: 1 } },
    holy: { name: '神聖之白', en: 'Holy in White', cn: '神圣之白', mark: '白', kind: 'gcd', tone: 'second', ...color, without: ['mono'], cost: { paint: 1 } },
    comet: { name: '隕星之黑', en: 'Comet in Black', cn: '陨星之黑', mark: '黑', kind: 'gcd', tone: 'second', span: 3.3, ...color, cost: { paint: 1, mono: 1 } },
    hammer1: { name: '重錘敲章', en: 'Hammer Stamp', cn: '重锤敲章', mark: '敲', kind: 'gcd', tone: 'third', cost: { hammer: 1 }, without: ['brush2', 'brush3'], gain: { brush2: 1 } },
    hammer2: { name: '重錘掠刷', en: 'Hammer Brush', cn: '重锤掠刷', mark: '刷', kind: 'gcd', tone: 'third', cost: { hammer: 1, brush2: 1 }, gain: { brush3: 1 } },
    hammer3: { name: '重錘拋光', en: 'Polishing Hammer', cn: '重锤抛光', mark: '拋', kind: 'gcd', tone: 'third', cost: { hammer: 1, brush3: 1 } },
    prism: { name: '天星棱光', en: 'Star Prism', cn: '天星棱光', mark: '棱', kind: 'gcd', tone: 'third', ...color, cost: { prismR: 1 } },
    rainbow: { name: '彩虹點滴', en: 'Rainbow Drip', cn: '彩虹点滴', mark: '虹', kind: 'gcd', tone: 'third', cast: 4, span: 6, fast: ['brightR'], gain: { paint: 1 }, note: '繪靈幻景用完之後變瞬發' },
    pommotif: { name: '絨球彩繪', en: 'Pom Motif', cn: '绒球彩绘', mark: '絨', kind: 'gcd', tone: 'main', ...motif(0, 'pom') },
    wingmotif: { name: '翅膀彩繪', en: 'Wing Motif', cn: '翅膀彩绘', mark: '翅', kind: 'gcd', tone: 'main', ...motif(1, 'wing') },
    clawmotif: { name: '獸爪彩繪', en: 'Claw Motif', cn: '兽爪彩绘', mark: '爪', kind: 'gcd', tone: 'main', ...motif(2, 'claw') },
    mawmotif: { name: '尖牙彩繪', en: 'Maw Motif', cn: '尖牙彩绘', mark: '牙', kind: 'gcd', tone: 'main', ...motif(3, 'maw') },
    weaponmotif: { name: '重錘彩繪', en: 'Hammer Motif', cn: '重锤彩绘', mark: '錘', kind: 'gcd', tone: 'main', cast: 3, span: 4, without: ['weapon', 'hammer'], gain: { weapon: 1 } },
    skymotif: { name: '星空彩繪', en: 'Starry Sky Motif', cn: '星空彩绘', mark: '星', kind: 'gcd', tone: 'main', cast: 3, span: 4, without: ['sky', 'hyper'], gain: { sky: 1 } },
    red2: { name: '中火焰之紅', en: 'Fire II in Red', cn: '中火焰之红', mark: '火', kind: 'gcd', tone: 'main', cast: 1.5, ...plain, without: ['sub', 'hue', 'hue2'], gain: { hue: 1 } },
    green2: { name: '中勁風之綠', en: 'Aero II in Green', cn: '中劲风之绿', mark: '風', kind: 'gcd', tone: 'main', cast: 1.5, ...plain, cost: { hue: 1 }, gain: { hue2: 1 } },
    blue2: { name: '中水花之藍', en: 'Water II in Blue', cn: '中水花之蓝', mark: '水', kind: 'gcd', tone: 'main', cast: 1.5, ...plain, cost: { hue2: 1 }, gain: { palette: 25, paint: 1 } },
    cyan2: { name: '中暴雪之藍青', en: 'Blizzard II in Cyan', cn: '中暴雪之蓝青', mark: '雪', kind: 'gcd', tone: 'second', cast: 2.3, span: 3.3, ...color, without: ['hue', 'hue2'], cost: { sub: 1 }, gain: { hue: 1 } },
    yellow2: { name: '中巨岩之純黃', en: 'Stone II in Yellow', cn: '中巨岩之纯黄', mark: '岩', kind: 'gcd', tone: 'second', cast: 2.3, span: 3.3, ...color, cost: { sub: 1, hue: 1 }, gain: { hue2: 1 } },
    magenta2: { name: '中雷電之品紅', en: 'Thunder II in Magenta', cn: '中雷电之品红', mark: '雷', kind: 'gcd', tone: 'second', cast: 2.3, span: 3.3, ...color, cost: { sub: 1, hue2: 1 }, gain: { paint: 1 } },
    ...casterSpells,

    starry: { name: '星空構想', en: 'Starry Muse', cn: '星空构想', mark: '空', kind: 'ability', recast: 120, lasts: 20, buff: true, cost: { sky: 1 }, gain: { hyper: 5, subR: 1, prismR: 1 } },
    pommuse: { name: '絨球構想', en: 'Pom Muse', cn: '绒球构想', mark: '球', kind: 'ability', recast: 40, charges: 3, cost: { pom: 1 } },
    wingmuse: { name: '翅膀構想', en: 'Winged Muse', cn: '翅膀构想', mark: '翼', kind: 'ability', recast: 40, charges: 3, pool: 'pommuse', cost: { wing: 1 }, clears: ['madeen'], gain: { moogle: 1 } },
    clawmuse: { name: '獸爪構想', en: 'Clawed Muse', cn: '兽爪构想', mark: '獸', kind: 'ability', recast: 40, charges: 3, pool: 'pommuse', cost: { claw: 1 } },
    mawmuse: { name: '尖牙構想', en: 'Fanged Muse', cn: '尖牙构想', mark: '尖', kind: 'ability', recast: 40, charges: 3, pool: 'pommuse', cost: { maw: 1 }, clears: ['moogle'], gain: { madeen: 1 } },
    hammermuse: { name: '重錘構想', en: 'Striking Muse', cn: '重锤构想', mark: '重', kind: 'ability', recast: 60, charges: 2, lasts: 30, cost: { weapon: 1 }, clears: ['brush2', 'brush3'], gain: { hammer: 3 } },
    moogle: { name: '莫古利激流', en: 'Mog of the Ages', cn: '莫古利激流', mark: '莫', kind: 'ability', recast: 30, cost: { moogle: 1 } },
    madeen: { name: '馬蒂恩懲罰', en: 'Retribution of the Madeen', cn: '马蒂恩惩罚', mark: '馬', kind: 'ability', recast: 30, pool: 'moogle', cost: { madeen: 1 } },
    subtractive: { name: '減色混合', en: 'Subtractive Palette', cn: '减色混合', mark: '減', kind: 'ability', recast: 1, without: ['sub'], cost: { palette: 50 }, paidBy: 'subR', gain: { sub: 3, mono: 1 } },
    smudge: { name: '速塗', en: 'Smudge', cn: '速涂', mark: '塗', kind: 'ability', recast: 20, lasts: 5 },
    tempera: { name: '坦培拉塗層', en: 'Tempera Coat', cn: '坦培拉涂层', mark: '坦', kind: 'ability', recast: 120, lasts: 10, gain: { coat: 1 } },
    grassa: { name: '油性坦培拉塗層', en: 'Tempera Grassa', cn: '油性坦培拉涂层', mark: '油', kind: 'ability', recast: 1, lasts: 10, cost: { coat: 1 } },
    ...casterRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [16, 30], hits: [], steps: readPlan(plan) },
};
