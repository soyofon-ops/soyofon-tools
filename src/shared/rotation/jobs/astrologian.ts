import { readPlan } from '../plan';
import type { JobData } from '../types';
import { healerRole, healerSpells } from './roles';

/** 60 GCDs: damage in full, both damage cards in every two-minute burst. */
const plan = `
  malefic lightspeed, combust3 star, malefic divination balance, malefic lord umbral, malefic spear oracle, malefic
  malefic, malefic, malefic, malefic, malefic, malefic
  malefic lady, combust3, malefic, malefic, malefic, malefic
  malefic, malefic, malefic, malefic, malefic, malefic
  malefic, combust3 star astral, malefic, malefic, malefic, malefic
  malefic, malefic, malefic, malefic, malefic, malefic
  malefic, combust3, malefic, malefic, malefic, malefic
  malefic, malefic, malefic, malefic, malefic, malefic
  malefic lightspeed, combust3 star, malefic divination balance, malefic lord umbral, malefic spear oracle, malefic lady
  malefic, malefic, malefic, malefic, malefic, malefic
`;

const astral = { id: 'astral', within: Infinity, until: 'umbral' };
const umbral = { id: 'umbral', within: Infinity, until: 'astral' };

/*
 * Every number checked on 2026-12-26 against the official job page of the Traditional Chinese server:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/astrologian/
 * Level 100, so replaced spells (煞星, 陽星相位 ...) are left out.
 * A duty starts with the astral cards already in hand and the umbral draw ready, hence `before`.
 */
export const astrologian: JobData = {
  id: 'astrologian', name: '占星術師', mode: 'standard', source: '繁中服 7.3', gcdWord: '魔法',
  before: ['astral'],
  skills: {
    malefic: { name: '落陷凶星', en: 'Fall Malefic', cn: '落陷凶星', mark: '凶', kind: 'gcd', tone: 'main', cast: 1.5 },
    combust3: { name: '焚灼', en: 'Combust III', cn: '焚灼', mark: '焚', kind: 'gcd', tone: 'main', lasts: 30 },
    gravity2: { name: '中重力', en: 'Gravity II', cn: '中重力', mark: '重', kind: 'gcd', tone: 'main', cast: 1.5 },
    macrocosmos: { name: '大宇宙', en: 'Macrocosmos', cn: '大宇宙', mark: '宇', kind: 'gcd', tone: 'second', cool: 180, lasts: 15 },
    aspected: { name: '吉星相位', en: 'Aspected Benefic', cn: '吉星相位', mark: '相', kind: 'gcd', tone: 'third', lasts: 15 },
    conjunction: { name: '陽星合相', en: 'Helios Conjunction', cn: '阳星合相', mark: '合', kind: 'gcd', tone: 'third', cast: 1.5, lasts: 15 },
    benefic: { name: '吉星', en: 'Benefic', cn: '吉星', mark: '吉', kind: 'gcd', tone: 'third', cast: 1.5 },
    benefic2: { name: '福星', en: 'Benefic II', cn: '福星', mark: '福', kind: 'gcd', tone: 'third', cast: 1.5 },
    helios: { name: '陽星', en: 'Helios', cn: '阳星', mark: '陽', kind: 'gcd', tone: 'third', cast: 1.5 },
    ascend: { name: '生辰', en: 'Ascend', cn: '生辰', mark: '辰', kind: 'gcd', tone: 'third', cast: 8 },
    ...healerSpells,

    lightspeed: { name: '光速', en: 'Lightspeed', cn: '光速', mark: '光', kind: 'ability', recast: 60, charges: 2, lasts: 15, cut: 2.5, buff: true },
    divination: { name: '占卜', en: 'Divination', cn: '占卜', mark: '占', kind: 'ability', recast: 120, lasts: 20, buff: true },
    oracle: { name: '神諭', en: 'Oracle', cn: '神谕', mark: '諭', kind: 'ability', recast: 1, needs: { id: 'divination', within: 30 } },
    astral: { name: '星極抽卡', en: 'Astral Draw', cn: '星极抽卡', mark: '極', kind: 'ability', recast: 55, turns: 'umbral', note: '進副本時已經抽好一次' },
    umbral: { name: '靈極抽卡', en: 'Umbral Draw', cn: '灵极抽卡', mark: '靈', kind: 'ability', recast: 55, turns: 'astral' },
    balance: { name: '太陽神之衡', en: 'The Balance', cn: '太阳神之衡', mark: '衡', kind: 'ability', recast: 1, lasts: 15, buff: true, needs: astral, note: '給近戰或坦克' },
    lord: { name: '王冠之領主', en: 'Lord of Crowns', cn: '王冠之领主', mark: '領', kind: 'ability', recast: 1, needs: astral },
    arrow: { name: '放浪神之箭', en: 'The Arrow', cn: '放浪神之箭', mark: '箭', kind: 'ability', recast: 1, lasts: 15, needs: astral },
    spire: { name: '建築神之塔', en: 'The Spire', cn: '建筑神之塔', mark: '塔', kind: 'ability', recast: 1, lasts: 30, needs: astral },
    spear: { name: '戰爭神之槍', en: 'The Spear', cn: '战争神之枪', mark: '槍', kind: 'ability', recast: 1, lasts: 15, buff: true, needs: umbral, note: '給遠程、法系或治療' },
    lady: { name: '王冠之貴婦', en: 'Lady of Crowns', cn: '王冠之贵妇', mark: '婦', kind: 'ability', recast: 1, needs: umbral },
    bole: { name: '世界樹之幹', en: 'The Bole', cn: '世界树之干', mark: '幹', kind: 'ability', recast: 1, lasts: 15, needs: umbral },
    ewer: { name: '河流神之瓶', en: 'The Ewer', cn: '河流神之瓶', mark: '瓶', kind: 'ability', recast: 1, lasts: 15, needs: umbral },
    star: { name: '地星', en: 'Earthly Star', cn: '地星', mark: '地', kind: 'ability', recast: 60, lasts: 20, note: '滿 10 秒變強，滿 20 秒自己爆' },
    detonation: { name: '星體爆轟', en: 'Stellar Detonation', cn: '星体爆轰', mark: '爆', kind: 'ability', recast: 3, needs: { id: 'star', within: 20 } },
    dignity: { name: '先天稟賦', en: 'Essential Dignity', cn: '先天禀赋', mark: '稟', kind: 'ability', recast: 40, charges: 3 },
    intersection: { name: '天星交錯', en: 'Celestial Intersection', cn: '天星交错', mark: '錯', kind: 'ability', recast: 30, charges: 2, lasts: 30 },
    opposition: { name: '天星衝日', en: 'Celestial Opposition', cn: '天星冲日', mark: '衝', kind: 'ability', recast: 60, lasts: 15 },
    collective: { name: '命運之輪', en: 'Collective Unconscious', cn: '命运之轮', mark: '輪', kind: 'ability', recast: 60, lasts: 18, note: '動作或移動就會消失' },
    horoscope: { name: '天宮圖', en: 'Horoscope', cn: '天宫图', mark: '宮', kind: 'ability', recast: 60, lasts: 10, note: '10 秒內放陽星或陽星合相，會變強並延長到 30 秒' },
    horoscope2: { name: '天宮圖（發動）', mark: '圖', kind: 'ability', recast: 1, needs: { id: 'horoscope', within: 40 }, note: '沒放陽星只能撐 10 秒' },
    exaltation: { name: '擢升', en: 'Exaltation', cn: '擢升', mark: '擢', kind: 'ability', recast: 60, lasts: 8 },
    synastry: { name: '星位合圖', en: 'Synastry', cn: '星位合图', mark: '位', kind: 'ability', recast: 120, lasts: 20 },
    neutral: { name: '中間學派', en: 'Neutral Sect', cn: '中间学派', mark: '派', kind: 'ability', recast: 120, lasts: 20 },
    sunsign: { name: '太陽星座', en: 'Sun Sign', cn: '太阳星座', mark: '座', kind: 'ability', recast: 1, lasts: 15, needs: { id: 'neutral', within: 30 } },
    microcosmos: { name: '小宇宙', en: 'Microcosmos', cn: '小宇宙', mark: '小', kind: 'ability', recast: 1, needs: { id: 'macrocosmos', within: 15 } },
    ...healerRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [13, 24], hits: [], steps: readPlan(plan) },
};
