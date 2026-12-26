import { readPlan } from '../plan';
import type { JobData } from '../types';
import { tankRole, status } from './roles';

/** 60 GCDs: 暗影鋒 as often as MP comes back. */
const plan = `
  hard edge, syphon shadow, disesteem delirium edge, scarlet salted edge, comeuppance salt bringer, torcleaver bringer carve
  souleater stride stride, bloodspiller, hard, syphon, souleater, hard
  syphon, souleater, hard, syphon, souleater, hard
  syphon edge, souleater, bloodspiller, hard, syphon, souleater
  hard, syphon, souleater delirium edge, scarlet, comeuppance, torcleaver
  bloodspiller carve, hard, syphon, souleater, hard edge, syphon
  souleater, bloodspiller, hard, syphon salted salt, souleater, hard
  syphon edge, souleater, bloodspiller, hard, syphon, souleater
  hard, syphon shadow, disesteem delirium edge, scarlet bringer edge, comeuppance stride edge, torcleaver bringer edge
  bloodspiller carve edge, souleater stride, bloodspiller, hard, syphon, souleater
`;

/** What every hit gives during 嗜血. */
const hit = { weapon: { blood: 10 } };

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/darkknight/
 * MP comes back by itself at a rate the page does not give, so what costs MP is only named.
 * 嗜血 (three times 10 暗血) comes with 血亂.
 */
export const darkknight: JobData = {
  id: 'darkknight', name: '暗黑騎士', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  gauges: {
    blood: { name: '暗血', unit: '點', max: 100, tone: 'warm' },
    dark: status('暗黑', 30, 1, { stretch: 60 }), deli: status('血亂', 15, 3), weapon: status('嗜血', 15, 3), comeR: status('報應', 30), torcR: status('戮山', 30), scornR: status('掠影的蔑視預備', 30),
  },
  skills: {
    hard: { name: '重斬', en: 'Hard Slash', cn: '重斩', mark: '斬', kind: 'gcd', tone: 'main', eats: hit },
    syphon: { name: '吸收斬', en: 'Syphon Strike', cn: '吸收斩', mark: '收', kind: 'gcd', tone: 'main', after: ['hard'], eats: hit },
    souleater: { name: '噬魂斬', en: 'Souleater', cn: '噬魂斩', mark: '噬', kind: 'gcd', tone: 'main', after: ['syphon'], gain: { blood: 20 }, eats: hit },
    bloodspiller: { name: '血濺', en: 'Bloodspiller', cn: '血溅', mark: '濺', kind: 'gcd', tone: 'second', free: true, cost: { blood: 50 }, without: ['deli'], eats: hit },
    scarlet: { name: '血紅亂', en: 'Scarlet Delirium', cn: '血红乱', mark: '紅', kind: 'gcd', tone: 'second', free: true, cost: { deli: 1 }, without: ['comeR', 'torcR'], gain: { comeR: 1 }, eats: hit },
    comeuppance: { name: '報應', en: 'Comeuppance', cn: '报应', mark: '報', kind: 'gcd', tone: 'second', free: true, cost: { deli: 1, comeR: 1 }, gain: { torcR: 1 }, eats: hit },
    torcleaver: { name: '戮山', en: 'Torcleaver', cn: '戮山', mark: '戮', kind: 'gcd', tone: 'second', free: true, cost: { deli: 1, torcR: 1 }, eats: hit },
    disesteem: { name: '掠影的蔑視', en: 'Disesteem', cn: '掠影的蔑视', mark: '蔑', kind: 'gcd', tone: 'third', free: true, cost: { scornR: 1 }, eats: hit },
    unleash: { name: '釋放', en: 'Unleash', cn: '释放', mark: '釋', kind: 'gcd', tone: 'main', eats: hit },
    stalwart: { name: '剛魂', en: 'Stalwart Soul', cn: '刚魂', mark: '剛', kind: 'gcd', tone: 'main', after: ['unleash'], gain: { blood: 20 }, eats: hit },
    quietus: { name: '寂滅', en: 'Quietus', cn: '寂灭', mark: '寂', kind: 'gcd', tone: 'second', free: true, cost: { blood: 50 }, without: ['deli'], eats: hit },
    impalement: { name: '刺穿', en: 'Impalement', cn: '刺穿', mark: '刺', kind: 'gcd', tone: 'second', free: true, cost: { deli: 1 }, eats: hit },
    unmend: { name: '傷殘', en: 'Unmend', cn: '伤残', mark: '殘', kind: 'gcd', tone: 'main', free: true, eats: hit, quickens: { stride: 5 } },

    edge: { name: '暗影鋒', en: 'Edge of Shadow', cn: '暗影锋', mark: '鋒', kind: 'ability', recast: 1, gain: { dark: 1 }, note: 'MP 3000' },
    flood: { name: '暗影波動', en: 'Flood of Shadow', cn: '暗影波动', mark: '波', kind: 'ability', recast: 1, pool: 'edge', gain: { dark: 1 }, note: 'MP 3000' },
    delirium: { name: '血亂', en: 'Delirium', cn: '血乱', mark: '亂', kind: 'ability', recast: 60, lasts: 15, buff: true, gain: { deli: 3, weapon: 3 } },
    shadow: { name: '掠影示現', en: 'Living Shadow', cn: '掠影示现', mark: '掠', kind: 'ability', recast: 120, lasts: 20, gain: { scornR: 1 } },
    bringer: { name: '暗影使者', en: 'Shadowbringer', cn: '暗影使者', mark: '使', kind: 'ability', recast: 60, charges: 2, want: { dark: 1 } },
    carve: { name: '精雕怒斬', en: 'Carve and Spit', cn: '精雕怒斩', mark: '精', kind: 'ability', recast: 60 },
    drain: { name: '吸血深淵', en: 'Abyssal Drain', cn: '吸血深渊', mark: '淵', kind: 'ability', recast: 60, pool: 'carve' },
    salted: { name: '腐穢大地', en: 'Salted Earth', cn: '腐秽大地', mark: '腐', kind: 'ability', recast: 90, lasts: 15 },
    salt: { name: '腐穢黑暗', en: 'Salt and Darkness', cn: '腐秽黑暗', mark: '黑', kind: 'ability', recast: 20, needs: { id: 'salted', within: 15 } },
    stride: { name: '暗影步', en: 'Shadowstride', cn: '暗影步', mark: '步', kind: 'ability', recast: 30, charges: 2 },
    night: { name: '至黑之夜', en: 'The Blackest Night', cn: '至黑之夜', mark: '夜', kind: 'ability', recast: 15, lasts: 7, note: 'MP 3000' },
    oblation: { name: '獻奉', en: 'Oblation', cn: '献奉', mark: '獻', kind: 'ability', recast: 60, charges: 2, lasts: 10 },
    vigil: { name: '暗影衛', en: 'Shadowed Vigil', cn: '暗影卫', mark: '衛', kind: 'ability', recast: 120, lasts: 15 },
    mind: { name: '棄明投暗', en: 'Dark Mind', cn: '弃明投暗', mark: '明', kind: 'ability', recast: 60, lasts: 10 },
    missionary: { name: '暗黑佈道', en: 'Dark Missionary', cn: '暗黑布道', mark: '佈', kind: 'ability', recast: 90, lasts: 15 },
    living: { name: '行屍走肉', en: 'Living Dead', cn: '行尸走肉', mark: '屍', kind: 'ability', recast: 300, lasts: 10 },
    grit: { name: '深惡痛絕', en: 'Grit', cn: '深恶痛绝', mark: '惡', kind: 'ability', recast: 2 },
    ...tankRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [7, 30], hits: [], steps: readPlan(plan) },
};
