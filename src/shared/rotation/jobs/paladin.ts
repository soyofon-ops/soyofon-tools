import { readPlan } from '../plan';
import type { JobData } from '../types';
import { tankRole, status } from './roles';

/** 60 GCDs: both 60 s bursts in 戰逃反應. */
const plan = `
  fast, riot, royal fof imperator, conf scorn expiacion, faith intervene intervene, truth
  valor honor, goring, atone, supp, sep, holy
  fast, riot, royal, atone scorn expiacion, supp, sep
  holy, fast, riot, royal, atone, supp
  fast, riot, royal fof imperator, conf scorn expiacion, faith, truth
  valor honor, goring, sep, atone, supp, sep
  holy, fast, riot, royal scorn expiacion, atone, supp
  sep, holy, fast, riot, royal, atone
  fast, riot, royal fof imperator, conf scorn expiacion, faith intervene intervene, truth
  valor honor, goring, supp, sep, atone, supp
`;

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/paladin/
 * 忠義 comes from auto-attacks, so it is only named. Spells do not end a sword combo.
 */
export const paladin: JobData = {
  id: 'paladin', name: '騎士', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  gauges: {
    might: status('神聖魔法效果提高', 30), req: status('安魂祈禱', 30, 4), goringR: status('瀝血劍預備', 30), confR: status('悔罪預備', 30),
    atoneR: status('贖罪劍預備', 30), suppR: status('祈告劍預備', 30), sepR: status('葬送劍預備', 30),
    faithR: status('信念之劍', 30), truthR: status('真理之劍', 30), valorR: status('英勇之劍', 30), honorR: status('榮耀之劍預備', 30),
  },
  skills: {
    fast: { name: '先鋒劍', en: 'Fast Blade', cn: '先锋剑', mark: '先', kind: 'gcd', tone: 'main' },
    riot: { name: '暴亂劍', en: 'Riot Blade', cn: '暴乱剑', mark: '暴', kind: 'gcd', tone: 'main', after: ['fast'] },
    royal: { name: '王權劍', en: 'Royal Authority', cn: '王权剑', mark: '王', kind: 'gcd', tone: 'main', after: ['riot'], gain: { atoneR: 1, might: 1 } },
    atone: { name: '贖罪劍', en: 'Atonement', cn: '赎罪剑', mark: '贖', kind: 'gcd', tone: 'second', free: true, cost: { atoneR: 1 }, gain: { suppR: 1 } },
    supp: { name: '祈告劍', en: 'Supplication', cn: '祈告剑', mark: '祈', kind: 'gcd', tone: 'second', free: true, cost: { suppR: 1 }, gain: { sepR: 1 } },
    sep: { name: '葬送劍', en: 'Sepulchre', cn: '葬送剑', mark: '葬', kind: 'gcd', tone: 'second', free: true, cost: { sepR: 1 } },
    goring: { name: '瀝血劍', en: 'Goring Blade', cn: '沥血剑', mark: '瀝', kind: 'gcd', tone: 'second', free: true, cost: { goringR: 1 } },
    holy: { name: '聖靈', en: 'Holy Spirit', cn: '圣灵', mark: '靈', kind: 'gcd', tone: 'third', free: true, cast: 1.5, fast: ['might', 'req'] },
    conf: { name: '悔罪', en: 'Confiteor', cn: '悔罪', mark: '悔', kind: 'gcd', tone: 'third', free: true, cost: { confR: 1 }, eats: { req: {} }, gain: { faithR: 1 } },
    faith: { name: '信念之劍', en: 'Blade of Faith', cn: '信念之剑', mark: '信', kind: 'gcd', tone: 'third', free: true, cost: { faithR: 1 }, eats: { req: {} }, gain: { truthR: 1 } },
    truth: { name: '真理之劍', en: 'Blade of Truth', cn: '真理之剑', mark: '理', kind: 'gcd', tone: 'third', free: true, cost: { truthR: 1 }, eats: { req: {} }, gain: { valorR: 1 } },
    valor: { name: '英勇之劍', en: 'Blade of Valor', cn: '英勇之剑', mark: '英', kind: 'gcd', tone: 'third', free: true, cost: { valorR: 1 }, eats: { req: {} }, gain: { honorR: 1 } },
    eclipse: { name: '日全蝕', en: 'Total Eclipse', cn: '日全蚀', mark: '蝕', kind: 'gcd', tone: 'main' },
    prominence: { name: '日珥斬', en: 'Prominence', cn: '日珥斩', mark: '珥', kind: 'gcd', tone: 'main', after: ['eclipse'], gain: { might: 1 } },
    circle: { name: '聖環', en: 'Holy Circle', cn: '圣环', mark: '環', kind: 'gcd', tone: 'third', free: true, cast: 1.5, fast: ['might', 'req'] },
    bash: { name: '盾牌猛擊', en: 'Shield Bash', cn: '盾牌猛击', mark: '擊', kind: 'gcd', tone: 'main', free: true },
    lob: { name: '投盾', en: 'Shield Lob', cn: '投盾', mark: '投', kind: 'gcd', tone: 'main', free: true },
    clemency: { name: '深仁厚澤', en: 'Clemency', cn: '深仁厚泽', mark: '仁', kind: 'gcd', tone: 'third', free: true, cast: 1.5 },

    fof: { name: '戰逃反應', en: 'Fight or Flight', cn: '战逃反应', mark: '逃', kind: 'ability', recast: 60, lasts: 20, buff: true, gain: { goringR: 1 } },
    imperator: { name: '絕對統治', en: 'Imperator', cn: '绝对统治', mark: '統', kind: 'ability', recast: 60, lasts: 30, gain: { req: 4, confR: 1 } },
    honor: { name: '榮耀之劍', en: 'Blade of Honor', cn: '荣耀之剑', mark: '榮', kind: 'ability', recast: 1, cost: { honorR: 1 } },
    expiacion: { name: '償贖劍', en: 'Expiacion', cn: '偿赎剑', mark: '償', kind: 'ability', recast: 30 },
    scorn: { name: '厄運流轉', en: 'Circle of Scorn', cn: '厄运流转', mark: '厄', kind: 'ability', recast: 30, lasts: 15 },
    intervene: { name: '調停', en: 'Intervene', cn: '调停', mark: '調', kind: 'ability', recast: 30, charges: 2 },
    sheltron: { name: '聖盾陣', en: 'Holy Sheltron', cn: '圣盾阵', mark: '陣', kind: 'ability', recast: 5, lasts: 8, note: '忠義 50' },
    intervention: { name: '干預', en: 'Intervention', cn: '干预', mark: '干', kind: 'ability', recast: 10, lasts: 8, note: '忠義 50' },
    cover: { name: '保護', en: 'Cover', cn: '保护', mark: '護', kind: 'ability', recast: 120, lasts: 12, note: '忠義 50' },
    guardian: { name: '極致防禦', en: 'Guardian', cn: '极致防御', mark: '極', kind: 'ability', recast: 120, lasts: 15 },
    bulwark: { name: '壁壘', en: 'Bulwark', cn: '壁垒', mark: '壘', kind: 'ability', recast: 90, lasts: 10 },
    veil: { name: '聖光幕簾', en: 'Divine Veil', cn: '圣光幕帘', mark: '幕', kind: 'ability', recast: 90, lasts: 30 },
    passage: { name: '武裝戍衛', en: 'Passage of Arms', cn: '武装戍卫', mark: '戍', kind: 'ability', recast: 120, lasts: 18, note: '動作或移動就會消失' },
    hallowed: { name: '神聖領域', en: 'Hallowed Ground', cn: '神圣领域', mark: '域', kind: 'ability', recast: 420, lasts: 10 },
    ironwill: { name: '鋼鐵信念', en: 'Iron Will', cn: '钢铁信念', mark: '鋼', kind: 'ability', recast: 2 },
    ...tankRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [6, 29], hits: [], steps: readPlan(plan) },
};
