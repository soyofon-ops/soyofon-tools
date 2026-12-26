import type { JobData, Step } from '../types';

const first = ['rt', 'sb', 'cs', 'wt', 'db'];
const second = ['rt', 'lb', 'ht', 'fc', 'db'];
/** Abilities after each GCD, counted from 1. */
const abilities: Record<number, string> = {
  2: 'lc', 3: 'bl gk', 4: 'hj ls', 5: 'dd ns', 6: 'sd', 7: 'sc ls', 8: 'rd md', 11: 'ww', 16: 'hj', 17: 'md', 21: 'ww', 26: 'lc', 27: 'ls gk', 28: 'hj ns', 29: 'md', 30: 'sd', 31: 'sc ww',
  40: 'hj', 41: 'md ww', 50: 'lc', 51: 'bl gk', 52: 'hj ww', 53: 'dd ns', 54: 'ls', 55: 'sd', 56: 'sc md', 57: 'ls rd',
};
const steps: Step[] = Array.from({ length: 60 }, (_, i) => ({ g: i ? [...first, ...second][i % 10]! : 'tt', o: abilities[i + 1]?.split(' ') ?? [] }));

/** Names, recasts and durations from the official job page of the Traditional Chinese server. */
export const dragoon: JobData = {
  id: 'dragoon', name: '龍騎士', mode: 'standard', source: '繁中服', gcdWord: '戰技',
  skills: {
    tt: { name: '精準刺', en: "True Thrust", cn: '精准刺', mark: '刺', kind: 'gcd', tone: 'main' },
    rt: { name: '龍眼雷電', en: "Raiden Thrust", cn: '龙眼雷电', mark: '雷', kind: 'gcd', tone: 'main', after: ['db'] },
    sb: { name: '螺旋擊', en: "Spiral Blow", cn: '螺旋击', mark: '螺', kind: 'gcd', tone: 'second', lasts: 30, after: ['tt', 'rt'] },
    cs: { name: '櫻花繚亂', en: "Chaotic Spring", cn: '樱花缭乱', mark: '櫻', kind: 'gcd', tone: 'second', lasts: 24, after: ['sb'] },
    wt: { name: '龍尾大迴旋', en: "Wheeling Thrust", cn: '龙尾大回旋', mark: '尾', kind: 'gcd', tone: 'second', after: ['cs'] },
    lb: { name: '前衝刺', en: "Lance Barrage", cn: '前冲刺', mark: '前', kind: 'gcd', tone: 'third', after: ['tt', 'rt'] },
    ht: { name: '蒼天刺', en: "Heavens' Thrust", cn: '苍穹刺', mark: '蒼', kind: 'gcd', tone: 'third', after: ['lb'] },
    fc: { name: '龍牙龍爪', en: "Fang and Claw", cn: '龙牙龙爪', mark: '牙', kind: 'gcd', tone: 'third', after: ['ht'] },
    db: { name: '雲蒸龍變', en: "Drakesbane", cn: '云蒸龙变', mark: '變', kind: 'gcd', tone: 'main', after: ['wt', 'fc'] },
    pt: { name: '貫穿尖', en: "Piercing Talon", cn: '贯穿尖', mark: '貫', kind: 'gcd', tone: 'main', free: true },
    lc: { name: '猛槍', en: "Lance Charge", cn: '猛枪', mark: '猛', kind: 'ability', recast: 60, lasts: 20, buff: true },
    bl: { name: '戰鬥連禱', en: "Battle Litany", cn: '战斗连祷', mark: '連', kind: 'ability', recast: 120, lasts: 20, buff: true },
    gk: { name: '武神槍', en: "Geirskogul", cn: '武神枪', mark: '武', kind: 'ability', recast: 60, lasts: 20 },
    ns: { name: '死者之岸', en: "Nastrond", cn: '死者之岸', mark: '岸', kind: 'ability', recast: 2, needs: { id: 'gk', within: 20 } },
    hj: { name: '高跳', en: "High Jump", cn: '高跳', mark: '高', kind: 'ability', recast: 30, lock: 0.8 },
    md: { name: '幻象衝', en: "Mirage Dive", cn: '幻象冲', mark: '幻', kind: 'ability', recast: 1, needs: { id: 'hj', within: 15 } },
    sd: { name: '墜星衝', en: "Stardiver", cn: '坠星冲', mark: '墜', kind: 'ability', recast: 30, lock: 1.5, needs: { id: 'gk', within: 20 } },
    sc: { name: '渡星衝', en: "Starcross", cn: '渡星冲', mark: '渡', kind: 'ability', recast: 1, needs: { id: 'sd', within: 20 } },
    dd: { name: '龍炎衝', en: "Dragonfire Dive", cn: '龙炎冲', mark: '炎', kind: 'ability', recast: 120, lock: 0.8 },
    rd: { name: '龍炎昇', en: "Rise of the Dragon", cn: '龙炎升', mark: '昇', kind: 'ability', recast: 1, needs: { id: 'dd', within: 30 } },
    ww: { name: '天龍點睛', en: "Wyrmwind Thrust", cn: '天龙点睛', mark: '睛', kind: 'ability', recast: 10, bank: { id: 'rt', per: 2 } },
    ls: { name: '龍劍', en: "Life Surge", cn: '龙剑', mark: '劍', kind: 'ability', recast: 40, charges: 2, lasts: 5, buff: true },
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [10, 19], hits: [], steps },
};
