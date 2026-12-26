import { readPlan } from '../plan';
import type { JobData } from '../types';
import { rangedRole, status } from './roles';

/** 60 GCDs: the three songs in turn; what depends on chance is left out. */
const plan = `
  stormbite minuet empyreal, caustic heartbreak, burst raging finale, encore voice barrage, resonant sidewinder heartbreak, refulgent heartbreak
  burst, burst empyreal heartbreak, burst, burst, burst, burst
  burst, burst empyreal, burst, burst, burst, burst
  jaws ballad, burst empyreal, burst, burst, burst, burst
  burst heartbreak, burst empyreal, burst, burst, burst sidewinder, burst
  burst heartbreak, burst empyreal, burst, burst, burst, jaws
  burst paeon heartbreak, burst empyreal, burst, burst, burst, burst
  burst heartbreak, burst empyreal, burst, burst, burst, burst
  burst minuet heartbreak, burst empyreal, burst raging finale, encore voice barrage, resonant sidewinder heartbreak, refulgent heartbreak
  jaws, apex empyreal heartbreak, blast, burst, burst, burst
`;

/** A song ends the one before it. */
const song = (id: string, coda: string) => ({ gain: { [id]: 1, [coda]: 1 }, clears: ['minuet', 'ballad', 'paeon'] });

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/bard/
 * Whether 鷹眼, 詩心 and 靈魂吟唱 come is up to chance, so what needs them is only named. The speed 軍神的讚美歌 gives depends on 詩心 too and is left out.
 */
export const bard: JobData = {
  id: 'bard', name: '吟遊詩人', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  gauges: {
    minuet: status('放浪神的小步舞曲', 45), ballad: status('賢者的敘事謠', 45), paeon: status('軍神的讚美歌', 45),
    codaM: status('放浪神的尾聲'), codaB: status('賢者的尾聲'), codaP: status('軍神的尾聲'),
    barrage: status('紛亂箭', 10), blastR: status('爆破箭預備', 10), resoR: status('共鳴箭預備', 30), encoreR: status('光明神的返場餘音預備', 30),
  },
  skills: {
    burst: { name: '爆裂射擊', en: 'Burst Shot', cn: '爆裂射击', mark: '爆', kind: 'gcd', tone: 'main' },
    refulgent: { name: '輝煌箭', en: 'Refulgent Arrow', cn: '辉煌箭', mark: '輝', kind: 'gcd', tone: 'second', eats: { barrage: {} }, note: '要有鷹眼（看機率）或紛亂箭' },
    stormbite: { name: '狂風蝕箭', en: 'Stormbite', cn: '狂风蚀箭', mark: '風', kind: 'gcd', tone: 'main', lasts: 45 },
    caustic: { name: '烈毒咬箭', en: 'Caustic Bite', cn: '烈毒咬箭', mark: '毒', kind: 'gcd', tone: 'main', lasts: 45 },
    jaws: { name: '伶牙俐齒', en: 'Iron Jaws', cn: '伶牙俐齿', mark: '伶', kind: 'gcd', tone: 'main', lasts: 45, note: '兩個持續傷害都還在才有用' },
    apex: { name: '絕峰箭', en: 'Apex Arrow', cn: '绝峰箭', mark: '峰', kind: 'gcd', tone: 'second', gain: { blastR: 1 }, note: '靈魂吟唱 20 以上，80 以上才會給爆破箭' },
    blast: { name: '爆破箭', en: 'Blast Arrow', cn: '爆破箭', mark: '破', kind: 'gcd', tone: 'second', cost: { blastR: 1 } },
    resonant: { name: '共鳴箭', en: 'Resonant Arrow', cn: '共鸣箭', mark: '鳴', kind: 'gcd', tone: 'second', cost: { resoR: 1 } },
    encore: { name: '光明神的返場餘音', en: 'Radiant Encore', cn: '光明神的返场余音', mark: '返', kind: 'gcd', tone: 'second', cost: { encoreR: 1 } },
    ladonsbite: { name: '百首龍牙箭', en: 'Ladonsbite', cn: '百首龙牙箭', mark: '百', kind: 'gcd', tone: 'main' },
    shadowbite: { name: '影噬箭', en: 'Shadowbite', cn: '影噬箭', mark: '影', kind: 'gcd', tone: 'second', eats: { barrage: {} }, note: '要有鷹眼（看機率）或紛亂箭' },

    minuet: { name: '放浪神的小步舞曲', en: "The Wanderer's Minuet", cn: '放浪神的小步舞曲', mark: '舞', kind: 'ability', recast: 120, lasts: 45, ...song('minuet', 'codaM') },
    ballad: { name: '賢者的敘事謠', en: "Mage's Ballad", cn: '贤者的叙事谣', mark: '賢', kind: 'ability', recast: 120, lasts: 45, ...song('ballad', 'codaB') },
    paeon: { name: '軍神的讚美歌', en: "Army's Paeon", cn: '军神的赞美歌', mark: '軍', kind: 'ability', recast: 120, lasts: 45, ...song('paeon', 'codaP') },
    raging: { name: '猛者強擊', en: 'Raging Strikes', cn: '猛者强击', mark: '猛', kind: 'ability', recast: 120, lasts: 20, buff: true },
    voice: { name: '戰鬥之聲', en: 'Battle Voice', cn: '战斗之声', mark: '戰', kind: 'ability', recast: 120, lasts: 20, buff: true },
    finale: { name: '光明神的最終樂章', en: 'Radiant Finale', cn: '光明神的最终乐章', mark: '終', kind: 'ability', recast: 110, lasts: 20, buff: true, when: (g) => (['codaM', 'codaB', 'codaP'].some(g.n) ? null : '要先唱過一首戰歌'), clears: ['codaM', 'codaB', 'codaP'], gain: { encoreR: 1 }, note: '唱過越多種歌越強' },
    barrage: { name: '紛亂箭', en: 'Barrage', cn: '纷乱箭', mark: '紛', kind: 'ability', recast: 120, lasts: 10, buff: true, gain: { barrage: 1, resoR: 1 } },
    empyreal: { name: '九天連箭', en: 'Empyreal Arrow', cn: '九天连箭', mark: '九', kind: 'ability', recast: 15 },
    pitch: { name: '完美音調', en: 'Pitch Perfect', cn: '完美音调', mark: '音', kind: 'ability', recast: 1, want: { minuet: 1 }, note: '要有詩心' },
    sidewinder: { name: '側風誘導箭', en: 'Sidewinder', cn: '侧风诱导箭', mark: '側', kind: 'ability', recast: 60 },
    heartbreak: { name: '碎心箭', en: 'Heartbreak Shot', cn: '碎心箭', mark: '碎', kind: 'ability', recast: 15, charges: 3 },
    rain: { name: '死亡箭雨', en: 'Rain of Death', cn: '死亡箭雨', mark: '雨', kind: 'ability', recast: 15, charges: 3, pool: 'heartbreak' },
    troubadour: { name: '行吟', en: 'Troubadour', cn: '行吟', mark: '行', kind: 'ability', recast: 90, lasts: 15 },
    minne: { name: '大地神的抒情戀歌', en: "Nature's Minne", cn: '大地神的抒情恋歌', mark: '戀', kind: 'ability', recast: 120, lasts: 15 },
    paean: { name: '光陰神的禮讚凱歌', en: "The Warden's Paean", cn: '光阴神的礼赞凯歌', mark: '凱', kind: 'ability', recast: 45, lasts: 30 },
    repelling: { name: '後躍射擊', en: 'Repelling Shot', cn: '后跃射击', mark: '後', kind: 'ability', recast: 30 },
    ...rangedRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [6, 17], hits: [], steps: readPlan(plan) },
};
