import { readPlan } from '../plan';
import type { JobData } from '../types';
import { rangedRole, status } from './roles';

/** 68 GCDs: both 超荷 in the second burst. */
const plan = `
  anchor reassemble double, saw checkmate, excavator stabilizer queen, metal reassemble hyper, blazing wildfire, blazing double
  blazing checkmate, blazing double, blazing checkmate, drill double checkmate, drill double checkmate, split
  slug, clean, split, slug, clean, drill
  anchor, split, slug, clean, split hyper double, blazing checkmate
  blazing double, blazing checkmate, blazing double, blazing reassemble, drill, saw
  excavator queen, slug, clean, split, slug, drill
  anchor checkmate, clean, split, slug, clean, split
  slug double, drill, clean, split, slug, clean
  split checkmate, slug, clean, drill, anchor queen, saw double
  excavator stabilizer checkmate, metal double checkmate, split hyper wildfire, blazing double, blazing checkmate, blazing double
  blazing checkmate, blazing reassemble, drill hyper double, blazing checkmate, blazing double, blazing checkmate
  blazing double, blazing
`;

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/machinist/
 * 
 */
export const machinist: JobData = {
  id: 'machinist', name: '機工士', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  gauges: {
    heat: { name: '槍管熱度', unit: '點', max: 100, tone: 'warm' }, battery: { name: '電能', unit: '點', max: 100, tone: 'cool' },
    over: { name: '過熱', unit: '階', max: 5, lasts: 10, tone: 'warm' },
    hyperR: status('超荷預備', 30), metalR: status('全金屬爆發預備', 30), excaR: status('掘地飛輪預備', 30), wild: status('野火', 10), queen: status('后型自走人偶', 12),
  },
  skills: {
    split: { name: '熱分裂彈', en: 'Heated Split Shot', cn: '热分裂弹', mark: '分', kind: 'gcd', tone: 'main', gain: { heat: 5 } },
    slug: { name: '熱獨頭彈', en: 'Heated Slug Shot', cn: '热独头弹', mark: '獨', kind: 'gcd', tone: 'main', after: ['split'], gain: { heat: 5 } },
    clean: { name: '熱狙擊彈', en: 'Heated Clean Shot', cn: '热狙击弹', mark: '狙', kind: 'gcd', tone: 'main', after: ['slug'], gain: { heat: 5, battery: 10 } },
    drill: { name: '鑽頭', en: 'Drill', cn: '钻头', mark: '鑽', kind: 'gcd', tone: 'second', free: true, cool: 20, charges: 2 },
    anchor: { name: '空氣錨', en: 'Air Anchor', cn: '空气锚', mark: '錨', kind: 'gcd', tone: 'second', free: true, cool: 40, gain: { battery: 20 } },
    saw: { name: '迴轉飛鋸', en: 'Chain Saw', cn: '回转飞锯', mark: '鋸', kind: 'gcd', tone: 'second', free: true, cool: 60, gain: { battery: 20, excaR: 1 } },
    excavator: { name: '掘地飛輪', en: 'Excavator', cn: '掘地飞轮', mark: '輪', kind: 'gcd', tone: 'second', free: true, cost: { excaR: 1 }, gain: { battery: 20 } },
    metal: { name: '全金屬爆發', en: 'Full Metal Field', cn: '全金属爆发', mark: '全', kind: 'gcd', tone: 'second', free: true, cost: { metalR: 1 } },
    blazing: { name: '烈焰彈', en: 'Blazing Shot', cn: '烈焰弹', mark: '焰', kind: 'gcd', tone: 'third', free: true, recast: 1.5, cost: { over: 1 }, quickens: { double: 15, checkmate: 15 }, note: '雙將和將死少 15 秒冷卻' },
    scattergun: { name: '霰彈槍', en: 'Scattergun', cn: '霰弹枪', mark: '霰', kind: 'gcd', tone: 'main', gain: { heat: 10 } },
    bioblaster: { name: '毒化衝擊', en: 'Bioblaster', cn: '毒化冲击', mark: '毒', kind: 'gcd', tone: 'second', free: true, cool: 20, charges: 2, pool: 'drill', lasts: 15 },
    crossbow: { name: '自動連弩', en: 'Auto Crossbow', cn: '自动连弩', mark: '弩', kind: 'gcd', tone: 'third', free: true, recast: 1.5, cost: { over: 1 } },

    reassemble: { name: '整備', en: 'Reassemble', cn: '整备', mark: '整', kind: 'ability', recast: 55, charges: 2, lasts: 5, note: '下一個戰技必定暴擊加直擊' },
    hyper: { name: '超荷', en: 'Hypercharge', cn: '超荷', mark: '荷', kind: 'ability', recast: 10, lasts: 10, buff: true, cost: { heat: 50 }, paidBy: 'hyperR', gain: { over: 5 } },
    stabilizer: { name: '槍管加熱', en: 'Barrel Stabilizer', cn: '枪管加热', mark: '槍', kind: 'ability', recast: 120, gain: { hyperR: 1, metalR: 1 } },
    wildfire: { name: '野火', en: 'Wildfire', cn: '野火', mark: '野', kind: 'ability', recast: 120, lasts: 10, buff: true, gain: { wild: 1 }, note: '10 秒內最多算 6 個戰技' },
    detonator: { name: '起爆', en: 'Detonator', cn: '起爆', mark: '起', kind: 'ability', recast: 1, cost: { wild: 1 } },
    double: { name: '雙將', en: 'Double Check', cn: '双将', mark: '雙', kind: 'ability', recast: 30, charges: 3 },
    checkmate: { name: '將死', en: 'Checkmate', cn: '将死', mark: '將', kind: 'ability', recast: 30, charges: 3 },
    queen: { name: '后型自走人偶', en: 'Automaton Queen', cn: '后型自走人偶', mark: '后', kind: 'ability', recast: 6, lasts: 12, want: { battery: 50 }, clears: ['battery'], gain: { queen: 1 }, note: '電能全部用掉，越多越痛' },
    overdrive: { name: '超檔后型人偶', en: 'Queen Overdrive', cn: '超档后型人偶', mark: '檔', kind: 'ability', recast: 15, cost: { queen: 1 } },
    tactician: { name: '策動', en: 'Tactician', cn: '策动', mark: '策', kind: 'ability', recast: 90, lasts: 15 },
    dismantle: { name: '武裝解除', en: 'Dismantle', cn: '武装解除', mark: '武', kind: 'ability', recast: 120, lasts: 10 },
    flamethrower: { name: '火焰噴射器', en: 'Flamethrower', cn: '火焰喷射器', mark: '噴', kind: 'ability', recast: 60, lasts: 10, note: '動作或移動就會停' },
    ...rangedRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [19, 44], hits: [], steps: readPlan(plan) },
};
