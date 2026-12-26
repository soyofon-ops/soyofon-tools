import { readPlan } from '../plan';
import type { JobData } from '../types';
import { meleeRole, status } from './roles';

/** 69 GCDs: two 祖靈降臨 in the second burst. */
const plan = `
  steel, hunter, flanksting ire rattle, winder, swiftcoil twinfang twinblood, huntcoil twinfang twinblood
  reawaken, gen1 leg1, gen2 leg2, gen3 leg3, gen4 leg4, ouroboros
  winder, swiftcoil twinfang twinblood, huntcoil twinfang twinblood, fury flyfang flyblood, reaving, swift
  hindsting rattle, steel, hunter, flanksbane rattle, winder, swiftcoil twinfang twinblood
  huntcoil twinfang twinblood, fury flyfang flyblood, reaving, swift, hindsbane rattle, steel
  hunter, flanksting rattle, reaving, swift, hindsting rattle, reawaken
  gen1 leg1, gen2 leg2, gen3 leg3, gen4 leg4, ouroboros, winder
  huntcoil twinfang twinblood, swiftcoil twinfang twinblood, fury flyfang flyblood, steel, hunter, flanksbane rattle
  reaving, swift, hindsbane rattle, steel, hunter, flanksting rattle
  reaving, swift, reawaken ire, gen1 leg1, gen2 leg2, gen3 leg3
  gen4 leg4, ouroboros, reawaken, gen1 leg1, gen2 leg2, gen3 leg3
  gen4 leg4, ouroboros, fury flyfang flyblood
`;

/** Follow-ups that have to come before the next GCD. */
const tail = (name: string) => status(name, 0, 1, { brief: true });

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/viper/
 * Which of two fangs is stronger changes with the one before it; the game marks it, so it is not checked here.
 */
export const viper: JobData = {
  id: 'viper', name: '毒蛇劍士', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  gauges: {
    coil: { name: '飛蛇之魂', unit: '階', max: 3, tone: 'warm' }, offer: { name: '靈力', unit: '點', max: 100, tone: 'cool' }, anguine: { name: '祖靈力', unit: '階', max: 5, lasts: 30, tone: 'cool' },
    hunt: status('猛襲', 40), swift: status('疾速', 40, 1, { haste: 0.15 }), awakeR: status('祖靈降臨預備', 30),
    huntR: status('貳之蛇【猛襲】', 30), swiftR: status('貳之蛇【疾速】', 30), huntD: status('貳之大蛇【猛襲】', 30), swiftD: status('貳之大蛇【疾速】', 30),
    rattle: tail('蛇尾擊'), lash: tail('蛇尾閃'), twinF: tail('雙牙連擊'), twinB: tail('雙牙亂擊'), threshF: tail('雙牙連閃'), threshB: tail('雙牙亂閃'), flyF: tail('飛蛇連尾擊'), flyB: tail('飛蛇亂尾擊'),
    leg1: tail('祖靈之蛇【壹】'), leg2: tail('祖靈之蛇【貳】'), leg3: tail('祖靈之蛇【參】'), leg4: tail('祖靈之蛇【肆】'),
  },
  skills: {
    steel: { name: '壹之牙【咬創】', en: 'Steel Fangs', cn: '壹之牙【咬创】', mark: '咬', kind: 'gcd', tone: 'main' },
    reaving: { name: '壹之牙【穿裂】', en: 'Reaving Fangs', cn: '壹之牙【穿裂】', mark: '穿', kind: 'gcd', tone: 'main' },
    hunter: { name: '貳之牙【猛襲】', en: "Hunter's Sting", cn: '贰之牙【猛袭】', mark: '猛', kind: 'gcd', tone: 'main', after: ['steel', 'reaving'], lasts: 40, gain: { hunt: 1 } },
    swift: { name: '貳之牙【疾速】', en: "Swiftskin's Sting", cn: '贰之牙【疾速】', mark: '疾', kind: 'gcd', tone: 'main', after: ['steel', 'reaving'], lasts: 40, gain: { swift: 1 } },
    flanksting: { name: '參之牙【側擊】', en: "Flanksting Strike", cn: '参之牙【侧击】', mark: '側', kind: 'gcd', tone: 'main', after: ['hunter'], gain: { offer: 10, rattle: 1 }, note: '側面' },
    flanksbane: { name: '參之牙【側裂】', en: "Flanksbane Fang", cn: '参之牙【侧裂】', mark: '裂', kind: 'gcd', tone: 'main', after: ['hunter'], gain: { offer: 10, rattle: 1 }, note: '側面' },
    hindsting: { name: '參之牙【背擊】', en: "Hindsting Strike", cn: '参之牙【背击】', mark: '背', kind: 'gcd', tone: 'main', after: ['swift'], gain: { offer: 10, rattle: 1 }, note: '背面' },
    hindsbane: { name: '參之牙【背裂】', en: "Hindsbane Fang", cn: '参之牙【背裂】', mark: '後', kind: 'gcd', tone: 'main', after: ['swift'], gain: { offer: 10, rattle: 1 }, note: '背面' },
    winder: { name: '壹之蛇【強碎】', en: 'Vicewinder', cn: '壹之蛇【强碎】', mark: '碎', kind: 'gcd', tone: 'second', free: true, span: 3, cool: 40, charges: 2, gain: { coil: 1, huntR: 1, swiftR: 1 } },
    huntcoil: { name: '貳之蛇【猛襲】', en: "Hunter's Coil", cn: '贰之蛇【猛袭】', mark: '襲', kind: 'gcd', tone: 'second', free: true, span: 3, cost: { huntR: 1 }, gain: { offer: 5, hunt: 1, twinF: 1, twinB: 1 }, note: '側面' },
    swiftcoil: { name: '貳之蛇【疾速】', en: "Swiftskin's Coil", cn: '贰之蛇【疾速】', mark: '蛇', kind: 'gcd', tone: 'second', free: true, span: 3, cost: { swiftR: 1 }, gain: { offer: 5, swift: 1, twinF: 1, twinB: 1 }, note: '背面' },
    fury: { name: '飛蛇之尾', en: 'Uncoiled Fury', cn: '飞蛇之尾', mark: '尾', kind: 'gcd', tone: 'second', free: true, span: 3.5, cost: { coil: 1 }, gain: { flyF: 1, flyB: 1 } },
    reawaken: { name: '祖靈降臨', en: 'Reawaken', cn: '祖灵降临', mark: '祖', kind: 'gcd', tone: 'third', free: true, span: 2.2, cost: { offer: 50 }, paidBy: 'awakeR', gain: { anguine: 5 } },
    gen1: { name: '祖靈之牙【壹】', en: 'First Generation', cn: '祖灵之牙【壹】', mark: '一', kind: 'gcd', tone: 'third', free: true, span: 2, cost: { anguine: 1 }, gain: { leg1: 1 } },
    gen2: { name: '祖靈之牙【貳】', en: 'Second Generation', cn: '祖灵之牙【贰】', mark: '二', kind: 'gcd', tone: 'third', free: true, span: 2, cost: { anguine: 1 }, gain: { leg2: 1 } },
    gen3: { name: '祖靈之牙【參】', en: 'Third Generation', cn: '祖灵之牙【参】', mark: '三', kind: 'gcd', tone: 'third', free: true, span: 2, cost: { anguine: 1 }, gain: { leg3: 1 } },
    gen4: { name: '祖靈之牙【肆】', en: 'Fourth Generation', cn: '祖灵之牙【肆】', mark: '四', kind: 'gcd', tone: 'third', free: true, span: 2, cost: { anguine: 1 }, gain: { leg4: 1 } },
    ouroboros: { name: '祖靈大蛇牙', en: 'Ouroboros', cn: '祖灵大蛇牙', mark: '終', kind: 'gcd', tone: 'third', free: true, span: 3, want: { anguine: 1 }, clears: ['anguine'], note: '結束祖靈降臨' },
    snap: { name: '飛蛇之牙', en: 'Writhing Snap', cn: '飞蛇之牙', mark: '牙', kind: 'gcd', tone: 'main', free: true },
    steelmaw: { name: '壹之大牙【咬創】', en: 'Steel Maw', cn: '壹之大牙【咬创】', mark: '壹', kind: 'gcd', tone: 'main' },
    reavingmaw: { name: '壹之大牙【穿裂】', en: 'Reaving Maw', cn: '壹之大牙【穿裂】', mark: '大', kind: 'gcd', tone: 'main' },
    huntbite: { name: '貳之大牙【猛襲】', en: "Hunter's Bite", cn: '贰之大牙【猛袭】', mark: '貳', kind: 'gcd', tone: 'main', lasts: 40, after: ['steelmaw', 'reavingmaw'], gain: { hunt: 1 } },
    swiftbite: { name: '貳之大牙【疾速】', en: "Swiftskin's Bite", cn: '贰之大牙【疾速】', mark: '速', kind: 'gcd', tone: 'main', lasts: 40, after: ['steelmaw', 'reavingmaw'], gain: { swift: 1 } },
    jagged: { name: '參之大牙【亂擊】', en: 'Jagged Maw', cn: '参之大牙【乱击】', mark: '參', kind: 'gcd', tone: 'main', after: ['huntbite', 'swiftbite'], gain: { offer: 10, lash: 1 } },
    bloodied: { name: '參之大牙【亂裂】', en: 'Bloodied Maw', cn: '参之大牙【乱裂】', mark: '亂', kind: 'gcd', tone: 'main', after: ['huntbite', 'swiftbite'], gain: { offer: 10, lash: 1 } },
    pit: { name: '壹之大蛇【強碎】', en: 'Vicepit', cn: '壹之大蛇【强碎】', mark: '強', kind: 'gcd', tone: 'second', free: true, span: 3, cool: 40, charges: 2, pool: 'winder', gain: { coil: 1, huntD: 1, swiftD: 1 } },
    huntden: { name: '貳之大蛇【猛襲】', en: "Hunter's Den", cn: '贰之大蛇【猛袭】', mark: '蟒', kind: 'gcd', tone: 'second', free: true, span: 3, cost: { huntD: 1 }, gain: { offer: 5, hunt: 1, threshF: 1, threshB: 1 } },
    swiftden: { name: '貳之大蛇【疾速】', en: "Swiftskin's Den", cn: '贰之大蛇【疾速】', mark: '迅', kind: 'gcd', tone: 'second', free: true, span: 3, cost: { swiftD: 1 }, gain: { offer: 5, swift: 1, threshF: 1, threshB: 1 } },

    ire: { name: '蛇靈氣', en: "Serpent's Ire", cn: '蛇灵气', mark: '靈', kind: 'ability', recast: 120, gain: { coil: 1, awakeR: 1 } },
    rattle: { name: '蛇尾擊', en: 'Death Rattle', cn: '蛇尾击', mark: '擊', kind: 'ability', recast: 1, cost: { rattle: 1 } },
    twinfang: { name: '雙牙連擊', en: 'Twinfang Bite', cn: '双牙连击', mark: '連', kind: 'ability', recast: 1, cost: { twinF: 1 } },
    twinblood: { name: '雙牙亂擊', en: 'Twinblood Bite', cn: '双牙乱击', mark: '雙', kind: 'ability', recast: 1, cost: { twinB: 1 } },
    flyfang: { name: '飛蛇連尾擊', en: 'Uncoiled Twinfang', cn: '飞蛇连尾击', mark: '飛', kind: 'ability', recast: 1, cost: { flyF: 1 } },
    flyblood: { name: '飛蛇亂尾擊', en: 'Uncoiled Twinblood', cn: '飞蛇乱尾击', mark: '翔', kind: 'ability', recast: 1, cost: { flyB: 1 } },
    leg1: { name: '祖靈之蛇【壹】', en: 'First Legacy', cn: '祖灵之蛇【壹】', mark: '甲', kind: 'ability', recast: 1, cost: { leg1: 1 } },
    leg2: { name: '祖靈之蛇【貳】', en: 'Second Legacy', cn: '祖灵之蛇【贰】', mark: '乙', kind: 'ability', recast: 1, cost: { leg2: 1 } },
    leg3: { name: '祖靈之蛇【參】', en: 'Third Legacy', cn: '祖灵之蛇【参】', mark: '丙', kind: 'ability', recast: 1, cost: { leg3: 1 } },
    leg4: { name: '祖靈之蛇【肆】', en: 'Fourth Legacy', cn: '祖灵之蛇【肆】', mark: '丁', kind: 'ability', recast: 1, cost: { leg4: 1 } },
    lash: { name: '蛇尾閃', en: 'Last Lash', cn: '蛇尾闪', mark: '閃', kind: 'ability', recast: 1, cost: { lash: 1 } },
    threshfang: { name: '雙牙連閃', en: 'Twinfang Thresh', cn: '双牙连闪', mark: '鏈', kind: 'ability', recast: 1, cost: { threshF: 1 } },
    threshblood: { name: '雙牙亂閃', en: 'Twinblood Thresh', cn: '双牙乱闪', mark: '爍', kind: 'ability', recast: 1, cost: { threshB: 1 } },
    slither: { name: '蛇行', en: 'Slither', cn: '蛇行', mark: '行', kind: 'ability', recast: 30, charges: 3 },
    ...meleeRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [25, 52], hits: [], steps: readPlan(plan) },
};
