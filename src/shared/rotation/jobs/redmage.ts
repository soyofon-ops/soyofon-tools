import { readPlan } from '../plan';
import type { JobData } from '../types';
import { casterRole, casterSpells, status } from './roles';

/** 64 GCDs: the sword combo with 魔元化 in every burst. */
const plan = `
  jolt, verthunder fleche contre, jolt, veraero embolden manafication, riposte thorns, zwerchhau corps
  redoublement corps engagement, verflare engagement, scorch, resolution prefulgence acceleration, veraero, grand
  jolt, veraero fleche swiftcast, verthunder, jolt, veraero, jolt
  verthunder contre, jolt, veraero acceleration, verthunder, riposte, zwerchhau
  redoublement fleche, verholy, scorch, resolution, grand, jolt
  verthunder, jolt, verthunder swiftcast acceleration, veraero contre, verthunder, grand fleche
  jolt, veraero, jolt, verthunder, jolt, veraero
  jolt, verthunder, jolt, veraero fleche, jolt, verthunder contre
  jolt, veraero swiftcast, verthunder, jolt, veraero corps corps, jolt
  verthunder embolden manafication, riposte thorns, zwerchhau fleche, redoublement engagement engagement, verholy, scorch
  resolution prefulgence acceleration, verthunder, riposte contre, zwerchhau
`;

/** Attacks use up 魔元化. */
const spend = { manaf: {} };
/** A spell that was really cast makes the next one instant, and any other skill ends that. */
const short = { fast: ['dual'], casted: { dual: 1 }, clears: ['dual', 'stack'], eats: spend };
const long = { ...short, fast: ['accel', 'dual'] };
const blade = (mana: number) => ({ cost: { black: mana, white: mana }, paidBy: 'sword', clears: ['dual'], eats: spend, gain: { stack: 1 } });

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/redmage/
 * 赤火焰預備 and 赤巨岩預備 come by chance unless 促進 is used, so they are only named.
 * 魔元化 pays three sword skills and ends after six attacks, which gives 光芒四射.
 */
export const redmage: JobData = {
  id: 'redmage', name: '赤魔道士', mode: 'standard', source: '繁中服 7.3', gcdWord: '魔法',
  dotsName: '魔元集',
  gauges: {
    white: { name: '白魔元', unit: '點', max: 100, tone: 'cool', quiet: true }, black: { name: '黑魔元', unit: '點', max: 100, tone: 'warm', quiet: true },
    stack: { name: '魔元集', unit: '階', max: 3, tone: 'warm', quiet: true },
    dual: status('連續魔法', 15), accel: status('促進', 20), grandR: status('顯貴衝擊預備', 30), sword: status('魔法劍術', 30, 3), manaf: status('魔元化', 30, 6, { then: { prefR: 1 } }), prefR: status('光芒四射預備', 30), thornR: status('荊棘環繞預備', 30),
  },
  skills: {
    verthunder: { name: '赤大雷電', en: 'Verthunder III', cn: '赤大雷电', mark: '雷', kind: 'gcd', tone: 'main', cast: 5, ...long, gain: { black: 6 } },
    veraero: { name: '赤大勁風', en: 'Veraero III', cn: '赤大劲风', mark: '風', kind: 'gcd', tone: 'main', cast: 5, ...long, gain: { white: 6 } },
    jolt: { name: '激盪', en: 'Jolt III', cn: '激荡', mark: '激', kind: 'gcd', tone: 'main', cast: 2, ...short, gain: { black: 2, white: 2 } },
    verfire: { name: '赤火焰', en: 'Verfire', cn: '赤火焰', mark: '火', kind: 'gcd', tone: 'main', cast: 2, ...short, gain: { black: 5 }, note: '要有赤火焰預備（看機率）' },
    verstone: { name: '赤巨岩', en: 'Verstone', cn: '赤巨岩', mark: '岩', kind: 'gcd', tone: 'main', cast: 2, ...short, gain: { white: 5 }, note: '要有赤巨岩預備（看機率）' },
    grand: { name: '顯貴衝擊', en: 'Grand Impact', cn: '显贵冲击', mark: '顯', kind: 'gcd', tone: 'main', cost: { grandR: 1 }, clears: ['dual', 'stack'], eats: spend, gain: { black: 3, white: 3 } },
    riposte: { name: '魔回刺', en: 'Enchanted Riposte', cn: '魔回刺', mark: '回', kind: 'gcd', tone: 'second', ...blade(20), recast: 1.5 },
    zwerchhau: { name: '魔交擊斬', en: 'Enchanted Zwerchhau', cn: '魔交击斩', mark: '交', kind: 'gcd', tone: 'second', ...blade(15), recast: 1.5, after: ['riposte'] },
    redoublement: { name: '魔連攻', en: 'Enchanted Redoublement', cn: '魔连攻', mark: '連', kind: 'gcd', tone: 'second', ...blade(15), recast: 2.2, after: ['zwerchhau'] },
    verflare: { name: '赤火光', en: 'Verflare', cn: '赤火光', mark: '光', kind: 'gcd', tone: 'third', cost: { stack: 3 }, clears: ['dual'], eats: spend, gain: { black: 11 } },
    verholy: { name: '赤神聖', en: 'Verholy', cn: '赤神圣', mark: '聖', kind: 'gcd', tone: 'third', cost: { stack: 3 }, clears: ['dual'], eats: spend, gain: { white: 11 } },
    scorch: { name: '焦熱', en: 'Scorch', cn: '焦热', mark: '焦', kind: 'gcd', tone: 'third', after: ['verflare', 'verholy'], clears: ['dual'], eats: spend, gain: { black: 4, white: 4 } },
    resolution: { name: '決斷', en: 'Resolution', cn: '决断', mark: '決', kind: 'gcd', tone: 'third', after: ['scorch'], clears: ['dual'], eats: spend, gain: { black: 4, white: 4 } },
    verthunder2: { name: '赤中雷電', en: 'Verthunder II', cn: '赤中雷电', mark: '電', kind: 'gcd', tone: 'main', cast: 2, ...short, gain: { black: 7 } },
    veraero2: { name: '赤中勁風', en: 'Veraero II', cn: '赤中劲风', mark: '勁', kind: 'gcd', tone: 'main', cast: 2, ...short, gain: { white: 7 } },
    impact: { name: '衝擊', en: 'Impact', cn: '冲击', mark: '衝', kind: 'gcd', tone: 'main', cast: 5, ...long, gain: { black: 3, white: 3 } },
    moulinet: { name: '魔劃圓斬・一段', en: 'Enchanted Moulinet', cn: '魔划圆斩・一段', mark: '一', kind: 'gcd', tone: 'second', ...blade(20), recast: 1.5 },
    moulinet2: { name: '魔劃圓斬・二段', en: 'Enchanted Moulinet Deux', cn: '魔划圆斩・二段', mark: '二', kind: 'gcd', tone: 'second', ...blade(15), recast: 1.5, after: ['moulinet'] },
    moulinet3: { name: '魔劃圓斬・三段', en: 'Enchanted Moulinet Trois', cn: '魔划圆斩・三段', mark: '三', kind: 'gcd', tone: 'second', ...blade(15), recast: 1.5, after: ['moulinet2'] },
    reprise: { name: '魔續斬', en: 'Enchanted Reprise', cn: '魔续斩', mark: '續', kind: 'gcd', tone: 'second', cost: { black: 5, white: 5 }, clears: ['dual'] },
    vercure: { name: '赤療傷', en: 'Vercure', cn: '赤疗伤', mark: '療', kind: 'gcd', tone: 'main', cast: 2, fast: ['dual'], clears: ['dual', 'stack'], casted: { dual: 1 } },
    verraise: { name: '赤復活', en: 'Verraise', cn: '赤复活', mark: '活', kind: 'gcd', tone: 'main', cast: 10, fast: ['dual'], clears: ['dual', 'stack'], casted: { dual: 1 } },
    ...casterSpells,

    embolden: { name: '鼓勵', en: 'Embolden', cn: '鼓励', mark: '鼓', kind: 'ability', recast: 120, lasts: 20, buff: true, gain: { thornR: 1 } },
    manafication: { name: '魔元化', en: 'Manafication', cn: '魔元化', mark: '魔', kind: 'ability', recast: 110, lasts: 30, buff: true, gain: { sword: 3, manaf: 6 } },
    acceleration: { name: '促進', en: 'Acceleration', cn: '促进', mark: '促', kind: 'ability', recast: 55, charges: 2, lasts: 20, gain: { accel: 1, grandR: 1 }, note: '下一個長詠唱變瞬發' },
    fleche: { name: '飛刺', en: 'Fleche', cn: '飞刺', mark: '飛', kind: 'ability', recast: 25 },
    contre: { name: '六分反擊', en: 'Contre Sixte', cn: '六分反击', mark: '六', kind: 'ability', recast: 35 },
    corps: { name: '短兵相接', en: 'Corps-a-corps', cn: '短兵相接', mark: '短', kind: 'ability', recast: 35, charges: 2 },
    engagement: { name: '交劍', en: 'Engagement', cn: '交剑', mark: '劍', kind: 'ability', recast: 35, charges: 2 },
    displacement: { name: '移轉', en: 'Displacement', cn: '移转', mark: '移', kind: 'ability', recast: 35, charges: 2, pool: 'engagement' },
    thorns: { name: '荊棘環繞', en: 'Vice of Thorns', cn: '荆棘环绕', mark: '荊', kind: 'ability', recast: 1, cost: { thornR: 1 } },
    prefulgence: { name: '光芒四射', en: 'Prefulgence', cn: '光芒四射', mark: '芒', kind: 'ability', recast: 1, cost: { prefR: 1 }, note: '魔元化 6 階用完才有' },
    barrier: { name: '抗死', en: 'Magick Barrier', cn: '抗死', mark: '抗', kind: 'ability', recast: 120, lasts: 10 },
    ...casterRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [36, 45], hits: [], steps: readPlan(plan) },
};
