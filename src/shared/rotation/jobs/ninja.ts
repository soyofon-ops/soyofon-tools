import { readPlan } from '../plan';
import type { JobData, Now, Skill } from '../types';
import { meleeRole, status } from './roles';

/** Every 百雷銃 has a 忍術 and 冰晶亂流之術 in it. The 印 come in by themselves, `ten` stands for the three after 天地人. */
const plan = `
  spinning kassatsu, gust, armor dokumori bunshin, spinning kunai dream, hyosho tcj, ten tenri
  raiton meisui, raiton zesho, kama, raijuM, raijuM, raijuM
  gust, armor bhavacakra, spinning, gust, aeolian, raiton, raijuM
  spinning, gust, aeolian bhavacakra, spinning, gust, armor
  spinning, suiton, gust kassatsu, aeolian bhavacakra, spinning
  gust kunai dream, hyosho bhavacakra, aeolian, spinning, raiton, raijuM
  gust, aeolian, spinning, gust, armor, spinning
  gust bhavacakra, raiton, raijuM, aeolian bunshin, spinning, gust, armor
  spinning, gust, aeolian, spinning, suiton, kama bhavacakra, gust kassatsu, aeolian, spinning, gust kunai dream, hyosho tcj
  ten tenri, raiton bhavacakra, raijuM dokumori zesho, raijuM meisui bhavacakra, aeolian, spinning
  gust, armor
`;

/** Every weaponskill is repeated by a clone, which gives 忍氣 too. */
const hit = { clones: { ninki: 5 } };
/** 月影雷獸預備 is lost with any weaponskill used close up. */
const near = { eats: hit, drops: ['raiju'] };

const SEALS = ['mten', 'mchi', 'mjin'];
/** The 印 so far, as one number with a digit for each: 1 天, 2 地, 3 人. */
const digits = (n: number): number[] => (n ? [...digits(Math.floor(n / 4)), n % 4] : []);
const names = (n: number[]) => n.map((x) => '天地人'[x - 1]).join('、');

/** While 天地人 lasts, every 印 is a 忍術 at once. How many there are and the last of them decide which, as they do otherwise. */
const NOW = [['fuma', 'fuma', 'fuma'], ['katon', 'raiton', 'hyoton'], ['huton', 'doton', 'suiton']];
const becomes = (now: Now, own: number) => { const n = digits(now.n('seals')); return now.n('tcj') && !n.includes(own) ? NOW[n.length]?.[own - 1] : undefined; };

const seal = (own: number): Partial<Skill> => ({
  part: true, free: true, recast: 0.5, lock: 0.5, cool: 20, charges: 2, keeps: ['seals'], ...(own === 1 ? {} : { pool: 'mten' }),
  // only the first one takes a charge, and none does after 活殺自在
  freedBy: 'kassatsu',
  uncooled: (now) => !!(now.n('seals') || now.n('kassatsu') || now.n('tcj')),
  recastOf: (now) => (now.n('tcj') ? (digits(now.n('seals')).length === 2 ? 1.5 : 1) : 0.5),
  shows: (now) => becomes(now, own),
  when: (now) => (digits(now.n('seals')).includes(own) ? '已經結過了，同一個印只能結一次' : null),
  effect: (now) => {
    const before = digits(now.n('seals'));
    const as = becomes(now, own);
    if (as === 'raiton') now.add('raiju', 1);
    if (as === 'huton' || as === 'suiton') now.add('hidden', 1);
    const done = before.length === 2 && now.n('tcj') > 0;
    if (done) now.set('tcj', 0);
    now.set('seals', done || before.length > 2 ? 0 : now.n('seals') * 4 + own);
  },
});

/** A 忍術 after its 印. The number of them and the last one decide which it is, so the others may come in any order. */
const jutsu = (usual: number[]): Partial<Skill> => {
  const last = usual.at(-1)!;
  const any = usual.length === 1;
  const fits = (n: number[]) => n.length === usual.length && (any || n.at(-1) === last);
  return {
    free: true, recast: 1.5, keeps: ['seals'], note: any ? '結任一個印' : `結${names(usual)}`,
    lead: (parts) => {
      const have = parts.map((id) => SEALS.indexOf(id) + 1);
      if (fits(have)) return [];
      if (have.length >= usual.length || have.includes(last) || new Set(have).size < have.length) return null;
      const others = [...usual.slice(0, -1), 1, 2, 3].filter((x, i, all) => x !== last && !have.includes(x) && all.indexOf(x) === i);
      return [...others.slice(0, usual.length - 1 - have.length), last].map((x) => SEALS[x - 1]!);
    },
    when: (now) => {
      const n = digits(now.n('seals'));
      return fits(n) ? null : `要先結${any ? '任一個印' : usual.map((x) => ` @${SEALS[x - 1]}`).join('')}${n.length ? `，現在結的是${names(n)}` : ''}`;
    },
    effect: (now) => { now.set('seals', 0); now.set('kassatsu', 0); },
  };
};
const JUTSU = ['fuma', 'katon', 'raiton', 'hyoton', 'huton', 'doton', 'suiton', 'hyosho', 'goka'];

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/ninja/
 * The page gives the recast with the level 45 trait in it, 2.12 s.
 * Every 印 is a GCD of 0.5 s, and the 忍術 after them one of 1.5 s. In 天地人 they take 1 s, 1 s and 1.5 s.
 * 活殺自在 is missing in the page's own list; 60 s and 15 s are the values of the game.
 * 水遁之術 is used 8 s before the pull, as most groups do, unless the plan begins with it.
 */
const old: Record<string, string[]> = {
  raiton: ['mten', 'mchi', 'raiton'], suiton: ['mten', 'mchi', 'mjin', 'suiton'], hyosho: ['mten', 'mjin', 'hyosho'], ten: ['mten', 'mchi', 'mjin'], fuma: ['mten', 'fuma'],
  huton: ['mjin', 'mchi', 'mten', 'huton'], katon: ['mchi', 'mten', 'katon'], goka: ['mchi', 'mten', 'goka'], hyoton: ['mten', 'mjin', 'hyoton'], doton: ['mten', 'mjin', 'mchi', 'doton'],
};
const parts = readPlan(plan).map(({ g, o }) => (old[g] ?? [g]).map((id, i, all) => ({ g: id, o: i === all.length - 1 ? o : [] })));
const steps = parts.flat();
/** Where the GCD with this number in the text above begins. */
const at = (n: number) => parts.slice(0, n).flat().length;

export const ninja: JobData = {
  id: 'ninja', name: '忍者', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  base: 2.12, prepull: [{ id: 'mten', ago: 9.5 }, { id: 'suiton', ago: 8 }],
  only: [
    { status: 'tcj', allow: SEALS, words: '在天地人的時候' },
    { status: 'seals', allow: [...SEALS, ...JUTSU], words: '會打斷結印，' },
  ],
  gauges: {
    ninki: { name: '忍氣', unit: '點', max: 100, tone: 'cool' },
    kaze: { name: '風纏', unit: '階', max: 5, tone: 'cool', quiet: true },
    raiju: { name: '月影雷獸預備', unit: '層', max: 3, lasts: 30, tone: 'warm' },
    hidden: status('忍隱', 20), kassatsu: status('活殺自在', 15), secret: status('秘技預備', 30), clones: status('分身之術', 30, 5), kamaR: status('殘影鐮鼬預備', 45), tcj: status('天地人', 6), tenriR: status('天理人道預備', 30), seals: { ...status('結印', 6, 63), brief: true },
  },
  skills: {
    spinning: { name: '雙刃旋', en: 'Spinning Edge', cn: '双刃旋', mark: '雙', kind: 'gcd', tone: 'main', gain: { ninki: 5 }, ...near },
    gust: { name: '絕風', en: 'Gust Slash', cn: '绝风', mark: '絕', kind: 'gcd', tone: 'main', after: ['spinning'], gain: { ninki: 5 }, ...near },
    aeolian: { name: '旋風刃', en: 'Aeolian Edge', cn: '旋风刃', mark: '旋', kind: 'gcd', tone: 'main', after: ['gust'], gain: { ninki: 15 }, ...near, eats: { ...hit, kaze: {} }, note: '背面，有風纏更痛' },
    armor: { name: '強甲破點突', en: 'Armor Crush', cn: '强甲破点突', mark: '強', kind: 'gcd', tone: 'main', after: ['gust'], gain: { ninki: 15, kaze: 2 }, ...near, note: '側面' },
    raijuF: { name: '月影雷獸爪', en: 'Forked Raiju', cn: '月影雷兽爪', mark: '爪', kind: 'gcd', tone: 'second', free: true, cost: { raiju: 1 }, gain: { ninki: 5 }, eats: hit },
    raijuM: { name: '月影雷獸牙', en: 'Fleeting Raiju', cn: '月影雷兽牙', mark: '牙', kind: 'gcd', tone: 'second', free: true, cost: { raiju: 1 }, gain: { ninki: 5 }, eats: hit },
    kama: { name: '殘影鐮鼬', en: 'Phantom Kamaitachi', cn: '残影镰鼬', mark: '鐮', kind: 'gcd', tone: 'second', free: true, cost: { kamaR: 1 }, gain: { ninki: 10 } },
    mten: { name: '天之印', en: 'Ten', cn: '天之印', mark: '天', kind: 'gcd', tone: 'third', ...seal(1) },
    mchi: { name: '地之印', en: 'Chi', cn: '地之印', mark: '地', kind: 'gcd', tone: 'third', ...seal(2) },
    mjin: { name: '人之印', en: 'Jin', cn: '人之印', mark: '人', kind: 'gcd', tone: 'third', ...seal(3) },
    raiton: { name: '雷遁之術', en: 'Raiton', cn: '雷遁之术', mark: '雷', kind: 'gcd', tone: 'third', ...jutsu([1, 2]), gain: { raiju: 1 } },
    suiton: { name: '水遁之術', en: 'Suiton', cn: '水遁之术', mark: '水', kind: 'gcd', tone: 'third', ...jutsu([1, 2, 3]), gain: { hidden: 1 }, note: '結天、地、人。軸的開頭沒有排，就當作開戰前 8 秒放過' },
    hyosho: { name: '冰晶亂流之術', en: 'Hyosho Ranryu', cn: '冰晶乱流之术', mark: '晶', kind: 'gcd', tone: 'third', ...jutsu([1, 3]), cost: { kassatsu: 1 } },
    fuma: { name: '風魔手裏劍', en: 'Fuma Shuriken', cn: '风魔手里剑', mark: '裏', kind: 'gcd', tone: 'third', ...jutsu([1]) },
    huton: { name: '風遁之術', en: 'Huton', cn: '风遁之术', mark: '遁', kind: 'gcd', tone: 'third', ...jutsu([3, 2, 1]), gain: { hidden: 1 } },
    katon: { name: '火遁之術', en: 'Katon', cn: '火遁之术', mark: '火', kind: 'gcd', tone: 'third', ...jutsu([2, 1]), without: ['kassatsu'] },
    goka: { name: '劫火滅卻之術', en: 'Goka Mekkyaku', cn: '劫火灭却之术', mark: '劫', kind: 'gcd', tone: 'third', ...jutsu([2, 1]), cost: { kassatsu: 1 } },
    hyoton: { name: '冰遁之術', en: 'Hyoton', cn: '冰遁之术', mark: '冰', kind: 'gcd', tone: 'third', ...jutsu([1, 3]), without: ['kassatsu'] },
    doton: { name: '土遁之術', en: 'Doton', cn: '土遁之术', mark: '土', kind: 'gcd', tone: 'third', ...jutsu([1, 3, 2]), lasts: 18 },
    blossom: { name: '血雨飛花', en: 'Death Blossom', cn: '血雨飞花', mark: '花', kind: 'gcd', tone: 'main', gain: { ninki: 5 }, eats: hit },
    hakke: { name: '八卦無刃殺', en: 'Hakke Mujinsatsu', cn: '八卦无刃杀', mark: '卦', kind: 'gcd', tone: 'main', after: ['blossom'], gain: { ninki: 5 }, eats: hit },
    dagger: { name: '飛刀', en: 'Throwing Dagger', cn: '飞刀', mark: '刀', kind: 'gcd', tone: 'main', free: true, gain: { ninki: 5 }, eats: hit },

    kunai: { name: '百雷銃', en: "Kunai's Bane", cn: '百雷铳', mark: '銃', kind: 'ability', recast: 60, lasts: 15, buff: true, cost: { hidden: 1 } },
    dokumori: { name: '介毒之術', en: 'Dokumori', cn: '介毒之术', mark: '毒', kind: 'ability', recast: 120, lasts: 20, buff: true, gain: { ninki: 40, secret: 1 } },
    bunshin: { name: '分身術', en: 'Bunshin', cn: '分身术', mark: '身', kind: 'ability', recast: 90, lasts: 30, cost: { ninki: 50 }, gain: { clones: 5, kamaR: 1 } },
    kassatsu: { name: '活殺自在', en: 'Kassatsu', cn: '活杀自在', mark: '活', kind: 'ability', recast: 60, lasts: 15, gain: { kassatsu: 1 }, note: '下一個忍術不用等天地人之印的次數，也不會用掉次數' },
    tcj: { name: '天地人', en: 'Ten Chi Jin', cn: '天地人', mark: '三', kind: 'ability', recast: 120, lasts: 6, run: 3, without: ['kassatsu'], gain: { tcj: 1, tenriR: 1 }, note: '接著的天、地、人直接變成忍術，不能移動' },
    tenri: { name: '天理人道', en: 'Tenri Jindo', cn: '天理人道', mark: '道', kind: 'ability', recast: 1, cost: { tenriR: 1 } },
    meisui: { name: '命水', en: 'Meisui', cn: '命水', mark: '命', kind: 'ability', recast: 120, lasts: 30, cost: { hidden: 1 }, gain: { ninki: 50 } },
    bhavacakra: { name: '六道輪迴', en: 'Bhavacakra', cn: '六道轮回', mark: '六', kind: 'ability', recast: 1, cost: { ninki: 50 }, without: ['secret'] },
    zesho: { name: '是生滅法', en: 'Zesho Meppo', cn: '是生灭法', mark: '滅', kind: 'ability', recast: 1, cost: { ninki: 50, secret: 1 } },
    frog: { name: '通靈之術・大蝦蟆', en: 'Hellfrog Medium', cn: '通灵之术・大虾蟆', mark: '蟆', kind: 'ability', recast: 1, pool: 'bhavacakra', cost: { ninki: 50 }, without: ['secret'] },
    deathfrog: { name: '通靈之術・蝦蟆仙', en: 'Deathfrog Medium', cn: '通灵之术・虾蟆仙', mark: '仙', kind: 'ability', recast: 1, pool: 'zesho', cost: { ninki: 50, secret: 1 } },
    dream: { name: '夢幻三段', en: 'Dream Within a Dream', cn: '梦幻三段', mark: '幻', kind: 'ability', recast: 60 },
    shukuchi: { name: '縮地', en: 'Shukuchi', cn: '缩地', mark: '縮', kind: 'ability', recast: 60, charges: 2 },
    shade: { name: '殘影', en: 'Shade Shift', cn: '残影', mark: '影', kind: 'ability', recast: 120, lasts: 20 },
    ...meleeRole,
  },
  old,
  sample: { name: '木人兩分半', gcd: 2.12, loop: [at(12), at(26) - 1], hits: [], steps },
};
