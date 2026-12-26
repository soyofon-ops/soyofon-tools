import { readPlan } from '../plan';
import type { JobData } from '../types';
import { rangedRole, status } from './roles';

/** 71 GCDs: every dance on time; what depends on chance is left out. */
const plan = `
  stdfinish, technical, step, step, step, step
  tecfinish devilment, starfall flourish fan4, tillana fan3, dawn, finishing, last
  reverse, fall, cascade, fountain, cascade, fountain
  cascade, fountain, cascade, fountain, standard, step
  step, stdfinish, last, cascade, fountain, cascade
  fountain, cascade, fountain, cascade flourish fan4, reverse fan3, fall
  finishing, last, fountain, cascade, fountain, cascade
  fountain, cascade, fountain, cascade, fountain, cascade
  standard, step, step, stdfinish, last, fountain
  cascade, fountain, cascade, technical, step, step
  step, step, tecfinish devilment, starfall flourish fan4, tillana fan3, dawn
  finishing, last, reverse, fall, fountain
`;

const dancing = ['step', 'stdfinish', 'tecfinish', 'enavant', 'waltz', 'samba', 'secondwind', 'armslength', 'headgraze', 'leggraze', 'footgraze', 'peloton'];

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/dancer/
 * 幻扇 and the 投擲 statuses come by chance and 伶俐 also from the group, so what needs them is only named.
 * The steps of a dance are drawn at random, so each is one 舞步 to be pressed as the gauge shows.
 * 標準舞步結束 can be the first GCD: the dance was then done 15 s before.
 */
export const dancer: JobData = {
  id: 'dancer', name: '舞者', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  only: [{ status: 'std', allow: dancing, words: '在跳舞時' }, { status: 'tec', allow: dancing, words: '在跳舞時' }],
  gauges: {
    step: { name: '舞步', unit: '步', max: 4, tone: 'cool' },
    std: status('標準舞步'), tec: status('技巧舞步'), lastR: status('落幕舞預備', 30), tillanaR: status('提拉納預備', 30), dawnR: status('拂曉舞預備', 30),
    starR: status('流星舞預備', 20), finishR: status('結束動作預備', 30), fan4R: status('扇舞・終預備', 30),
  },
  skills: {
    cascade: { name: '瀑瀉', en: 'Cascade', cn: '瀑泻', mark: '瀑', kind: 'gcd', tone: 'main' },
    fountain: { name: '噴泉', en: 'Fountain', cn: '喷泉', mark: '泉', kind: 'gcd', tone: 'main', after: ['cascade'] },
    reverse: { name: '逆瀑瀉', en: 'Reverse Cascade', cn: '逆瀑泻', mark: '逆', kind: 'gcd', tone: 'main', free: true, note: '瀑瀉有一半機率觸發，或用百花爭艷' },
    fall: { name: '墜噴泉', en: 'Fountainfall', cn: '坠喷泉', mark: '墜', kind: 'gcd', tone: 'main', free: true, note: '噴泉有一半機率觸發，或用百花爭艷' },
    saber: { name: '劍舞', en: 'Saber Dance', cn: '剑舞', mark: '劍', kind: 'gcd', tone: 'second', free: true, without: ['dawnR'], note: '伶俐 50' },
    dawn: { name: '拂曉舞', en: 'Dance of the Dawn', cn: '拂晓舞', mark: '曉', kind: 'gcd', tone: 'second', free: true, cost: { dawnR: 1 }, note: '伶俐 50' },
    standard: { name: '標準舞步', en: 'Standard Step', cn: '标准舞步', mark: '標', kind: 'gcd', tone: 'third', free: true, recast: 1.5, cool: 30, effect: (g) => { g.set('step', 0); g.set('std', 1); } },
    technical: { name: '技巧舞步', en: 'Technical Step', cn: '技巧舞步', mark: '技', kind: 'gcd', tone: 'third', free: true, recast: 1.5, cool: 120, effect: (g) => { g.set('step', 0); g.set('tec', 1); } },
    step: { name: '舞步', mark: '步', kind: 'gcd', tone: 'third', free: true, recast: 1, when: (g) => (g.n('std') || g.n('tec') ? (g.n('step') >= (g.n('std') ? 2 : 4) ? '已經跳滿了，可以結束舞步' : null) : '要先跳標準舞步或技巧舞步'), gain: { step: 1 }, note: '照量譜上的那一步按' },
    stdfinish: { name: '標準舞步結束', en: 'Standard Finish', cn: '标准舞步结束', mark: '結', kind: 'gcd', tone: 'third', free: true, recast: 1.5, lasts: 60, when: (g) => (g.first || (g.n('std') && g.n('step') === 2) ? null : g.n('std') ? '要先跳滿 2 步' : '要先跳標準舞步'), effect: (g) => { if (!g.n('std')) g.hold('standard', 15); g.set('std', 0); g.set('step', 0); }, gain: { lastR: 1 } },
    tecfinish: { name: '技巧舞步結束', en: 'Technical Finish', cn: '技巧舞步结束', mark: '終', kind: 'gcd', tone: 'third', free: true, recast: 1.5, lasts: 20, when: (g) => (g.n('tec') ? (g.n('step') === 4 ? null : '要先跳滿 4 步') : '要先跳技巧舞步'), effect: (g) => { g.set('tec', 0); g.set('step', 0); }, gain: { tillanaR: 1, dawnR: 1 } },
    tillana: { name: '提拉納', en: 'Tillana', cn: '提拉纳', mark: '提', kind: 'gcd', tone: 'second', free: true, cost: { tillanaR: 1 }, note: '得 50 伶俐' },
    starfall: { name: '流星舞', en: 'Starfall Dance', cn: '流星舞', mark: '星', kind: 'gcd', tone: 'second', free: true, cost: { starR: 1 } },
    last: { name: '落幕舞', en: 'Last Dance', cn: '落幕舞', mark: '幕', kind: 'gcd', tone: 'second', free: true, cost: { lastR: 1 } },
    finishing: { name: '結束動作', en: 'Finishing Move', cn: '结束动作', mark: '收', kind: 'gcd', tone: 'third', free: true, cool: 30, pool: 'standard', cost: { finishR: 1 }, gain: { lastR: 1 } },
    windmill: { name: '風車', en: 'Windmill', cn: '风车', mark: '車', kind: 'gcd', tone: 'main' },
    bladeshower: { name: '落刃雨', en: 'Bladeshower', cn: '落刃雨', mark: '刃', kind: 'gcd', tone: 'main', after: ['windmill'] },
    rising: { name: '升風車', en: 'Rising Windmill', cn: '升风车', mark: '升', kind: 'gcd', tone: 'main', free: true, note: '風車有一半機率觸發，或用百花爭艷' },
    bloodshower: { name: '落血雨', en: 'Bloodshower', cn: '落血雨', mark: '血', kind: 'gcd', tone: 'main', free: true, note: '落刃雨有一半機率觸發，或用百花爭艷' },

    devilment: { name: '進攻之探戈', en: 'Devilment', cn: '进攻之探戈', mark: '探', kind: 'ability', recast: 120, lasts: 20, buff: true, gain: { starR: 1 } },
    flourish: { name: '百花爭艷', en: 'Flourish', cn: '百花争艳', mark: '艷', kind: 'ability', recast: 60, gain: { finishR: 1, fan4R: 1 }, note: '下一次逆瀑瀉、墜噴泉和扇舞・急一定能用' },
    fan1: { name: '扇舞・序', en: 'Fan Dance', cn: '扇舞・序', mark: '序', kind: 'ability', recast: 1, note: '要有幻扇' },
    fan3: { name: '扇舞・急', en: 'Fan Dance III', cn: '扇舞・急', mark: '急', kind: 'ability', recast: 1, note: '扇舞有一半機率觸發，或用百花爭艷' },
    fan4: { name: '扇舞・終', en: 'Fan Dance IV', cn: '扇舞・终', mark: '扇', kind: 'ability', recast: 1, cost: { fan4R: 1 } },
    fan2: { name: '扇舞・破', en: 'Fan Dance II', cn: '扇舞・破', mark: '破', kind: 'ability', recast: 1, note: '要有幻扇' },
    enavant: { name: '前衝步', en: 'En Avant', cn: '前冲步', mark: '前', kind: 'ability', recast: 30, charges: 3 },
    waltz: { name: '治療之華爾滋', en: 'Curing Waltz', cn: '治疗之华尔滋', mark: '華', kind: 'ability', recast: 60 },
    samba: { name: '防守之桑巴', en: 'Shield Samba', cn: '防守之桑巴', mark: '桑', kind: 'ability', recast: 90, lasts: 15 },
    improvisation: { name: '即興表演', en: 'Improvisation', cn: '即兴表演', mark: '即', kind: 'ability', recast: 120, lasts: 15, note: '動作就會結束' },
    closed: { name: '閉式舞姿', en: 'Closed Position', cn: '闭式舞姿', mark: '閉', kind: 'ability', recast: 30 },
    ...rangedRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [10, 35], hits: [], steps: readPlan(plan) },
};
