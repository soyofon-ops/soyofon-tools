import { readPlan } from '../plan';
import type { JobData, Now } from '../types';
import { casterRole, casterSpells, status } from './roles';

/** 63 GCDs: three full rounds of fire and ice, two 魔泉. */
const plan = `
  fire3, thunder3 amplifier leylines, fire4, fire4, fire4, fire4
  despair manafont swiftcast, paradox triplecast, fire4, fire4, flarestar, fire4
  fire4, fire4, thunder3, fire4, xeno, despair
  blizzard3, blizzard4, paradox, fire3, fire4, fire4
  fire4, thunder3 swiftcast, paradox, fire4, xeno, fire4
  fire4, flarestar, despair, blizzard3, blizzard4, paradox
  thunder3, fire3, fire4, fire4, xeno, fire4
  paradox swiftcast, fire4, fire4, fire4, flarestar, thunder3
  despair manafont leylines, fire4, fire4, fire4, xeno amplifier triplecast, xeno
  xeno, paradox, fire4, fire4, fire4, flarestar
  thunder3, despair, blizzard3
`;

/** What a fire spell costs now: double in 星極火, unless a 靈極心 takes that away; nothing in 靈極冰. */
const price = (g: Now, mp: number) => (g.n('ice') ? 0 : g.n('fire') && !g.n('heart') ? 2 * mp : mp);
const enough = (mp: number) => (g: Now) => (g.n('mp') >= price(g, mp) ? null : `MP 不夠，要 ${price(g, mp)}`);
const burn = (g: Now, mp: number) => { g.set('mp', g.n('mp') - price(g, mp)); if (g.n('fire') && g.n('heart')) g.add('heart', -1); };
/** Ice spells bring MP back by the 靈極冰 there is. */
const regain = (g: Now) => { g.set('mp', Math.min(10000, g.n('mp') + [0, 2500, 5000, 10000][g.n('ice')]!)); };
const toFire = (g: Now, n: number) => {
  if (!g.n('fire')) g.set('thunder', 1);
  if (g.n('ice') === 3 && g.n('heart') === 3) g.set('paradox', 1);
  g.set('ice', 0); g.set('fire', n);
};
const toIce = (g: Now, n: number) => {
  if (!g.n('ice')) g.set('thunder', 1);
  if (g.n('fire') === 3) g.set('paradox', 1);
  g.set('fire', 0); g.set('star', 0); g.set('ice', n);
};

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/blackmage/
 * Since 7.2 星極火 and 靈極冰 stay until they change, and MP only comes back from ice spells and 魔泉, so all of it can be counted.
 * 靈極心 halves what a fire spell costs in 星極火; 火光 takes two thirds with it.
 */
export const blackmage: JobData = {
  id: 'blackmage', name: '黑魔道士', mode: 'standard', source: '繁中服 7.3', gcdWord: '魔法',
  dotsName: '元素',
  gauges: {
    fire: { name: '星極火', unit: '階', max: 3, tone: 'warm', quiet: true }, ice: { name: '靈極冰', unit: '階', max: 3, tone: 'cool', quiet: true },
    heart: { name: '靈極心', unit: '階', max: 3, tone: 'cool', quiet: true }, star: { name: '星極魂', unit: '階', max: 6, tone: 'warm' },
    poly: { name: '通曉', unit: '階', max: 3, every: 30, tone: 'cool' }, mp: { name: 'MP', unit: '點', max: 10000, start: 10000, tone: 'cool', quiet: true },
    paradox: status('悖論水晶'), thunder: status('雲砧'), firestarter: status('火苗', 30), triple: status('三連詠唱', 15, 3),
  },
  skills: {
    fire3: { name: '大火焰', en: 'Fire III', cn: '大火焰', mark: '火', kind: 'gcd', tone: 'main', cast: 3.5, fast: ['firestarter', 'triple'], castOf: (g, c) => (g.n('ice') === 3 ? c / 2 : c), when: (g) => (g.by === 'firestarter' ? null : enough(2000)(g)), effect: (g) => { if (g.by !== 'firestarter') burn(g, 2000); toFire(g, 3); }, note: '有火苗或在靈極冰時不用 MP，靈極冰滿階時詠唱減半' },
    fire4: { name: '超火焰', en: 'Fire IV', cn: '超火焰', mark: '炎', kind: 'gcd', tone: 'main', cast: 2, fast: ['triple'], want: { fire: 1 }, when: enough(800), effect: (g) => { burn(g, 800); g.add('star', 1); } },
    despair: { name: '絕望', en: 'Despair', cn: '绝望', mark: '絕', kind: 'gcd', tone: 'main', want: { fire: 1 }, when: (g) => (g.n('mp') >= 800 ? null : 'MP 不夠，至少要 800'), effect: (g) => { g.set('mp', 0); g.set('fire', 3); }, note: '用掉全部 MP' },
    flarestar: { name: '耀星', en: 'Flare Star', cn: '耀星', mark: '耀', kind: 'gcd', tone: 'main', cast: 2, fast: ['triple'], cost: { star: 6 } },
    paradox: { name: '悖論', en: 'Paradox', cn: '悖论', mark: '悖', kind: 'gcd', tone: 'second', cost: { paradox: 1 }, when: (g) => (g.n('ice') || g.n('mp') >= 1600 ? null : 'MP 不夠，要 1600'), effect: (g) => { if (g.n('fire')) { g.set('mp', g.n('mp') - 1600); g.set('firestarter', 1); } }, note: '在星極火時用 1600 MP，並給火苗' },
    blizzard3: { name: '大暴雪', en: 'Blizzard III', cn: '大暴雪', mark: '雪', kind: 'gcd', tone: 'second', cast: 3.5, fast: ['triple'], castOf: (g, c) => (g.n('fire') === 3 ? c / 2 : c), effect: (g) => { toIce(g, 3); }, note: '在星極火滿階時詠唱減半' },
    blizzard4: { name: '超暴雪', en: 'Blizzard IV', cn: '超暴雪', mark: '冰', kind: 'gcd', tone: 'second', cast: 2, fast: ['triple'], want: { ice: 1 }, effect: (g) => { g.set('heart', 3); regain(g); }, note: '靈極冰滿階時 MP 全滿' },
    xeno: { name: '異言', en: 'Xenoglossy', cn: '异言', mark: '異', kind: 'gcd', tone: 'third', cost: { poly: 1 } },
    thunder3: { name: '高階雷電', en: 'High Thunder', cn: '高阶雷电', mark: '雷', kind: 'gcd', tone: 'third', lasts: 30, cost: { thunder: 1 }, note: '換到另一種元素時會有雲砧' },
    fire2: { name: '高階中火焰', en: 'High Fire II', cn: '高阶中火焰', mark: '焰', kind: 'gcd', tone: 'main', cast: 3, fast: ['triple'], castOf: (g, c) => (g.n('ice') === 3 ? c / 2 : c), when: enough(1500), effect: (g) => { burn(g, 1500); toFire(g, 3); } },
    flare: { name: '火光', en: 'Flare', cn: '火光', mark: '光', kind: 'gcd', tone: 'main', cast: 2, fast: ['triple'], want: { fire: 1 }, when: (g) => (g.n('mp') >= 800 ? null : 'MP 不夠，至少要 800'), effect: (g) => { g.set('mp', g.n('heart') ? Math.floor(g.n('mp') / 3) : 0); g.set('heart', 0); g.set('fire', 3); g.add('star', 3); } },
    blizzard2: { name: '高階中暴雪', en: 'High Blizzard II', cn: '高阶中暴雪', mark: '暴', kind: 'gcd', tone: 'second', cast: 3, fast: ['triple'], castOf: (g, c) => (g.n('fire') === 3 ? c / 2 : c), effect: (g) => { toIce(g, 3); } },
    freeze: { name: '冰寒', en: 'Freeze', cn: '冰寒', mark: '寒', kind: 'gcd', tone: 'second', cast: 2, fast: ['triple'], want: { ice: 1 }, effect: (g) => { g.set('heart', 3); regain(g); } },
    foul: { name: '穢濁', en: 'Foul', cn: '秽浊', mark: '穢', kind: 'gcd', tone: 'third', cost: { poly: 1 } },
    thunder2: { name: '高階中雷電', en: 'High Thunder II', cn: '高阶中雷电', mark: '電', kind: 'gcd', tone: 'third', lasts: 24, cost: { thunder: 1 } },
    soul: { name: '靈極魂', en: 'Umbral Soul', cn: '灵极魂', mark: '魂', kind: 'gcd', tone: 'second', want: { ice: 1 }, effect: (g) => { g.add('ice', 1); g.add('heart', 1); regain(g); } },
    scathe: { name: '崩潰', en: 'Scathe', cn: '崩溃', mark: '崩', kind: 'gcd', tone: 'third', when: (g) => (g.n('mp') >= 800 ? null : 'MP 不夠，要 800'), effect: (g) => { g.set('mp', g.n('mp') - 800); }, note: '用 800 MP' },
    ...casterSpells,

    transpose: { name: '星靈移位', en: 'Transpose', cn: '星灵移位', mark: '移', kind: 'ability', recast: 5, when: (g) => (g.n('fire') || g.n('ice') ? null : '要先有星極火或靈極冰'), effect: (g) => { if (g.n('fire')) toIce(g, 1); else toFire(g, 1); } },
    manafont: { name: '魔泉', en: 'Manafont', cn: '魔泉', mark: '泉', kind: 'ability', recast: 100, want: { fire: 1 }, effect: (g) => { for (const [x, n] of [['mp', 10000], ['fire', 3], ['heart', 3], ['thunder', 1], ['paradox', 1]] as const) g.set(x, n); }, note: 'MP 全滿，並給悖論和雲砧' },
    leylines: { name: '黑魔紋', en: 'Ley Lines', cn: '黑魔纹', mark: '紋', kind: 'ability', recast: 120, charges: 2, lasts: 20, haste: 0.15, buff: true },
    triplecast: { name: '三連詠唱', en: 'Triplecast', cn: '三连咏唱', mark: '三', kind: 'ability', recast: 60, charges: 2, lasts: 15, buff: true, gain: { triple: 3 }, note: '接下來 3 個魔法不用詠唱' },
    amplifier: { name: '詳述', en: 'Amplifier', cn: '详述', mark: '詳', kind: 'ability', recast: 120, when: (g) => (g.n('fire') || g.n('ice') ? null : '要先有星極火或靈極冰'), gain: { poly: 1 } },
    between: { name: '魔紋步', en: 'Between the Lines', cn: '魔纹步', mark: '步', kind: 'ability', recast: 3, needs: { id: 'leylines', within: 20, times: Infinity } },
    retrace: { name: '魔紋重置', en: 'Retrace', cn: '魔纹重置', mark: '重', kind: 'ability', recast: 40, needs: { id: 'leylines', within: 20, times: Infinity } },
    manaward: { name: '魔法護盾', en: 'Manaward', cn: '魔法护盾', mark: '護', kind: 'ability', recast: 120, lasts: 20 },
    aetherial: { name: '乙太步', en: 'Aetherial Manipulation', cn: '以太步', mark: '乙', kind: 'ability', recast: 10 },
    ...casterRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [14, 37], hits: [], steps: readPlan(plan) },
};
