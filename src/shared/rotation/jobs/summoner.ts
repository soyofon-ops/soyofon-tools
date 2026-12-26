import { readPlan } from '../plan';
import type { JobData, Now } from '../types';
import { casterRole, casterSpells, status } from './roles';

/** 62 GCDs: the three small summons as 土, 風, 火. */
const plan = `
  ruin3, solar enksolar sunflare, uimpulse searing energy, uimpulse flash necrotize, uimpulse necrotize, uimpulse
  uimpulse lux, uimpulse, titan, topazrite mountain, topazrite mountain, topazrite mountain
  topazrite mountain, garuda, slipstream, emeraldrite, emeraldrite, emeraldrite
  emeraldrite, ifrit, cyclone, strike, rubyrite, rubyrite
  ruin4, ruin3, bahamut enkbahamut deathflare, aimpulse, aimpulse energy necrotize, aimpulse necrotize
  aimpulse, aimpulse, aimpulse, titan, topazrite mountain, topazrite mountain
  topazrite mountain, topazrite mountain, garuda, slipstream, emeraldrite, emeraldrite
  emeraldrite, emeraldrite, ifrit, cyclone, strike, rubyrite
  rubyrite, ruin4, ruin3, solar enksolar sunflare, uimpulse searing flash, uimpulse energy necrotize
  uimpulse necrotize lux, uimpulse, uimpulse, uimpulse, titan, topazrite mountain
  topazrite mountain, topazrite mountain
`;

const trances = ['sol', 'bah', 'phx'];
const ORDER = ['烈日龍神', '龍神', '烈日龍神', '鳳凰'];
/** The next of the three great summons, which bring the three small ones back. */
const great = (at: number[], id: string) => ({
  when: (g: Now) => (at.includes(g.n('turn') % 4) ? null : `還沒輪到，現在輪到${ORDER[g.n('turn') % 4]}`),
  gain: { [id]: 1, ruby: 1, topaz: 1, emerald: 1, ...(id === 'sol' ? { luxR: 1 } : {}) },
  effect: (g: Now) => { g.set('turn', (g.n('turn') + 1) % 4); },
});
const small = (id: string) => ({ cost: { [id]: 1 }, without: trances, clears: ['ember', 'stone', 'gale'] });

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/summoner/
 * The three great summons come in a fixed order: 烈日龍神, 龍神, 烈日龍神, 鳳凰. 卡邦庫爾 is out from the start.
 * Recasts of the summoned beings are left out, they act by themselves.
 */
export const summoner: JobData = {
  id: 'summoner', name: '召喚士', mode: 'standard', source: '繁中服 7.3', gcdWord: '魔法',
  dotsName: '乙太',
  gauges: {
    flow: { name: '乙太超流', unit: '階', max: 2, tone: 'cool' },
    ember: { name: '火屬性乙太', unit: '階', max: 2, lasts: 30, tone: 'warm', quiet: true }, stone: { name: '土屬性乙太', unit: '階', max: 4, lasts: 30, tone: 'warm', quiet: true }, gale: { name: '風屬性乙太', short: '風乙太', unit: '階', max: 4, lasts: 30, tone: 'warm', quiet: true },
    turn: status('召喚順序', 0, 4, { quiet: true }), ruby: status('紅寶石的奧秘'), topaz: status('黃寶石的奧秘'), emerald: status('綠寶石的奧秘'),
    sol: status('烈日龍神附體', 15), bah: status('龍神附體', 15), phx: status('鳳凰附體', 15),
    cycloneR: status('深紅旋風預備'), strikeR: status('深紅強襲預備'), slipR: status('螺旋氣流預備'), mountR: status('山崩預備'), ruinR: status('超毀滅預備', 60), flashR: status('灼熱之閃預備', 30), luxR: status('日光普照預備', 30),
  },
  skills: {
    ruin3: { name: '大毀滅', en: 'Ruin III', cn: '大毁灭', mark: '毀', kind: 'gcd', tone: 'main', cast: 1.5, without: trances },
    solar: { name: '烈日龍神召喚', en: 'Summon Solar Bahamut', cn: '烈日龙神召唤', mark: '烈', kind: 'gcd', tone: 'second', cool: 60, ...great([0, 2], 'sol'), lasts: 15 },
    bahamut: { name: '龍神召喚', en: 'Summon Bahamut', cn: '龙神召唤', mark: '龍', kind: 'gcd', tone: 'second', cool: 60, pool: 'solar', ...great([1], 'bah'), lasts: 15 },
    phoenix: { name: '鳳凰召喚', en: 'Summon Phoenix', cn: '凤凰召唤', mark: '鳳', kind: 'gcd', tone: 'second', cool: 60, pool: 'solar', ...great([3], 'phx'), lasts: 15 },
    uimpulse: { name: '靈極脈衝', en: 'Umbral Impulse', cn: '灵极脉冲', mark: '靈', kind: 'gcd', tone: 'main', want: { sol: 1 } },
    aimpulse: { name: '星極脈衝', en: 'Astral Impulse', cn: '星极脉冲', mark: '星', kind: 'gcd', tone: 'main', want: { bah: 1 } },
    fountain: { name: '靈泉之炎', en: 'Fountain of Fire', cn: '灵泉之炎', mark: '泉', kind: 'gcd', tone: 'main', want: { phx: 1 } },
    ifrit: { name: '火神召喚II', en: 'Summon Ifrit II', cn: '火神召唤II', mark: '火', kind: 'gcd', tone: 'third', ...small('ruby'), gain: { ember: 2, cycloneR: 1 } },
    titan: { name: '土神召喚II', en: 'Summon Titan II', cn: '土神召唤II', mark: '土', kind: 'gcd', tone: 'third', ...small('topaz'), gain: { stone: 4 } },
    garuda: { name: '風神召喚II', en: 'Summon Garuda II', cn: '风神召唤II', mark: '風', kind: 'gcd', tone: 'third', ...small('emerald'), gain: { gale: 4, slipR: 1 } },
    rubyrite: { name: '紅寶石之儀', en: 'Ruby Rite', cn: '红宝石之仪', mark: '紅', kind: 'gcd', tone: 'third', cast: 2.8, span: 3, cost: { ember: 1 } },
    topazrite: { name: '黃寶石之儀', en: 'Topaz Rite', cn: '黄宝石之仪', mark: '黃', kind: 'gcd', tone: 'third', cost: { stone: 1 }, gain: { mountR: 1 } },
    emeraldrite: { name: '綠寶石之儀', en: 'Emerald Rite', cn: '绿宝石之仪', mark: '綠', kind: 'gcd', tone: 'third', span: 1.5, cost: { gale: 1 } },
    cyclone: { name: '深紅旋風', en: 'Crimson Cyclone', cn: '深红旋风', mark: '旋', kind: 'gcd', tone: 'third', cost: { cycloneR: 1 }, gain: { strikeR: 1 } },
    strike: { name: '深紅強襲', en: 'Crimson Strike', cn: '深红强袭', mark: '襲', kind: 'gcd', tone: 'third', cost: { strikeR: 1 } },
    slipstream: { name: '螺旋氣流', en: 'Slipstream', cn: '螺旋气流', mark: '螺', kind: 'gcd', tone: 'third', cast: 3, span: 3.5, lasts: 15, cost: { slipR: 1 } },
    ruin4: { name: '超毀滅', en: 'Ruin IV', cn: '超毁灭', mark: '超', kind: 'gcd', tone: 'main', cost: { ruinR: 1 } },
    tridisaster: { name: '三重災禍', en: 'Tri-disaster', cn: '三重灾祸', mark: '災', kind: 'gcd', tone: 'main', cast: 1.5, without: trances },
    uflare: { name: '靈極火光', en: 'Umbral Flare', cn: '灵极火光', mark: '極', kind: 'gcd', tone: 'main', want: { sol: 1 } },
    aflare: { name: '星極火光', en: 'Astral Flare', cn: '星极火光', mark: '光', kind: 'gcd', tone: 'main', want: { bah: 1 } },
    brand: { name: '煉獄之炎', en: 'Brand of Purgatory', cn: '炼狱之炎', mark: '獄', kind: 'gcd', tone: 'main', want: { phx: 1 } },
    rubycat: { name: '紅寶石災變', en: 'Ruby Catastrophe', cn: '红宝石灾变', mark: '變', kind: 'gcd', tone: 'third', cast: 2.8, span: 3, cost: { ember: 1 } },
    topazcat: { name: '黃寶石災變', en: 'Topaz Catastrophe', cn: '黄宝石灾变', mark: '岩', kind: 'gcd', tone: 'third', cost: { stone: 1 }, gain: { mountR: 1 } },
    emeraldcat: { name: '綠寶石災變', en: 'Emerald Catastrophe', cn: '绿宝石灾变', mark: '翠', kind: 'gcd', tone: 'third', span: 1.5, cost: { gale: 1 } },
    physick: { name: '醫術', en: 'Physick', cn: '医术', mark: '醫', kind: 'gcd', tone: 'main', cast: 1.5 },
    resurrection: { name: '復生', en: 'Resurrection', cn: '复生', mark: '生', kind: 'gcd', tone: 'main', cast: 8 },
    carbuncle: { name: '卡邦庫爾召喚', en: 'Summon Carbuncle', cn: '卡邦库尔召唤', mark: '卡', kind: 'gcd', tone: 'main', cast: 1.5 },
    ...casterSpells,

    searing: { name: '灼熱之光', en: 'Searing Light', cn: '灼热之光', mark: '灼', kind: 'ability', recast: 120, lasts: 20, buff: true, gain: { flashR: 1 } },
    flash: { name: '灼熱之閃', en: 'Searing Flash', cn: '灼热之闪', mark: '閃', kind: 'ability', recast: 1, cost: { flashR: 1 } },
    energy: { name: '吸取能量', en: 'Energy Drain', cn: '吸取能量', mark: '吸', kind: 'ability', recast: 60, gain: { flow: 2, ruinR: 1 } },
    necrotize: { name: '壞死爆發', en: 'Necrotize', cn: '坏死爆发', mark: '壞', kind: 'ability', recast: 1, cost: { flow: 1 } },
    sunflare: { name: '烈日火光', en: 'Sunflare', cn: '烈日火光', mark: '陽', kind: 'ability', recast: 20, want: { sol: 1 } },
    enksolar: { name: '烈日龍神迸發', en: 'Enkindle Solar Bahamut', cn: '烈日龙神迸发', mark: '迸', kind: 'ability', recast: 20, want: { sol: 1 } },
    deathflare: { name: '死星火光', en: 'Deathflare', cn: '死星火光', mark: '死', kind: 'ability', recast: 20, want: { bah: 1 } },
    enkbahamut: { name: '龍神迸發', en: 'Enkindle Bahamut', cn: '龙神迸发', mark: '發', kind: 'ability', recast: 20, want: { bah: 1 } },
    rekindle: { name: '蘇生之炎', en: 'Rekindle', cn: '苏生之炎', mark: '蘇', kind: 'ability', recast: 20, want: { phx: 1 } },
    enkphoenix: { name: '鳳凰迸發', en: 'Enkindle Phoenix', cn: '凤凰迸发', mark: '凰', kind: 'ability', recast: 20, want: { phx: 1 } },
    mountain: { name: '山崩', en: 'Mountain Buster', cn: '山崩', mark: '山', kind: 'ability', recast: 1, cost: { mountR: 1 } },
    lux: { name: '日光普照', en: 'Lux Solaris', cn: '日光普照', mark: '普', kind: 'ability', recast: 60, cost: { luxR: 1 } },
    siphon: { name: '能量抽取', en: 'Energy Siphon', cn: '能量抽取', mark: '抽', kind: 'ability', recast: 60, pool: 'energy', gain: { flow: 2, ruinR: 1 } },
    painflare: { name: '痛苦火光', en: 'Painflare', cn: '痛苦火光', mark: '痛', kind: 'ability', recast: 1, cost: { flow: 1 } },
    aegis: { name: '守護之光', en: 'Radiant Aegis', cn: '守护之光', mark: '守', kind: 'ability', recast: 60, charges: 2, lasts: 30 },
    ...casterRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [8, 32], hits: [], steps: readPlan(plan) },
};
