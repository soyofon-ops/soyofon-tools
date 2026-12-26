import { readPlan } from '../plan';
import type { JobData } from '../types';
import { healerRole, healerSpells } from './roles';

/** 65 GCDs: damage in full, 蛇膽 spent as it comes so that none is lost. */
const plan = `
  dosis3 kerachole, eukrasia, edosis3, phlegma3 psyche ixochole, phlegma3, dosis3
  dosis3, dosis3, dosis3, dosis3, dosis3 taurochole, dosis3
  dosis3, dosis3, eukrasia, edosis3, dosis3, dosis3
  dosis3, dosis3 kerachole, dosis3, phlegma3, dosis3, dosis3
  dosis3, dosis3, dosis3, eukrasia, edosis3 ixochole, dosis3 psyche
  dosis3, dosis3, dosis3, dosis3, dosis3, dosis3
  dosis3 kerachole, dosis3, dosis3, dosis3, eukrasia, edosis3
  dosis3, dosis3, dosis3, dosis3 ixochole, dosis3, dosis3
  dosis3, dosis3, dosis3, dosis3, dosis3, eukrasia
  edosis3 kerachole, phlegma3, phlegma3 psyche, dosis3, dosis3, dosis3
  dosis3, dosis3, dosis3 ixochole, dosis3, dosis3
`;

const gall = { cost: { gall: 1 } };

/*
 * Every number checked on 2026-12-26 against the official job page of the Traditional Chinese server:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/sage/
 * Level 100, so replaced spells (注藥II, 均衡預後 ...) are left out.
 * 蛇膽 also fills outside combat, so a fight starts with three. 蛇刺 comes from broken shields, which a plan cannot know.
 * What does not end 均衡 is marked `free`: it waits through those spells.
 */
export const sage: JobData = {
  id: 'sage', name: '賢者', mode: 'standard', source: '繁中服 7.3', gcdWord: '魔法',
  gauges: { gall: { name: '蛇膽', unit: '個', max: 3, every: 20, start: 3, tone: 'cool' } },
  skills: {
    dosis3: { name: '注藥III', en: 'Dosis III', cn: '注药III', mark: '注', kind: 'gcd', tone: 'main', cast: 1.5, notAfter: ['eukrasia'] },
    eukrasia: { name: '均衡', en: 'Eukrasia', cn: '均衡', mark: '均', kind: 'gcd', tone: 'second', recast: 1 },
    edosis3: { name: '均衡注藥III', en: 'Eukrasian Dosis III', cn: '均衡注药III', mark: '毒', kind: 'gcd', tone: 'main', recast: 1.5, lasts: 30, after: ['eukrasia'] },
    phlegma3: { name: '發炎III', en: 'Phlegma III', cn: '发炎III', mark: '炎', kind: 'gcd', tone: 'second', cool: 40, charges: 2, free: true },
    toxikon2: { name: '箭毒II', en: 'Toxikon II', cn: '箭毒II', mark: '箭', kind: 'gcd', tone: 'main', free: true, note: '要有蛇刺，盾被打破才會拿到' },
    pneuma: { name: '魂靈風息', en: 'Pneuma', cn: '魂灵风息', mark: '魂', kind: 'gcd', tone: 'second', cast: 1.5, cool: 120, free: true },
    dyskrasia2: { name: '失衡II', en: 'Dyskrasia II', cn: '失衡II', mark: '失', kind: 'gcd', tone: 'main', notAfter: ['eukrasia'] },
    edyskrasia: { name: '均衡失衡', en: 'Eukrasian Dyskrasia', cn: '均衡失衡', mark: '群', kind: 'gcd', tone: 'main', recast: 1.5, lasts: 30, after: ['eukrasia'] },
    ediagnosis: { name: '均衡診斷', en: 'Eukrasian Diagnosis', cn: '均衡诊断', mark: '盾', kind: 'gcd', tone: 'third', recast: 1.5, lasts: 30, after: ['eukrasia'] },
    eprognosis2: { name: '均衡預後II', en: 'Eukrasian Prognosis II', cn: '均衡预后II', mark: '罩', kind: 'gcd', tone: 'third', recast: 1.5, lasts: 30, after: ['eukrasia'] },
    diagnosis: { name: '診斷', en: 'Diagnosis', cn: '诊断', mark: '診', kind: 'gcd', tone: 'third', cast: 1.5, notAfter: ['eukrasia'] },
    prognosis: { name: '預後', en: 'Prognosis', cn: '预后', mark: '預', kind: 'gcd', tone: 'third', cast: 2, notAfter: ['eukrasia'] },
    egeiro: { name: '復甦', en: 'Egeiro', cn: '复苏', mark: '甦', kind: 'gcd', tone: 'third', cast: 8, free: true },
    esuna: { ...healerSpells['esuna']!, free: true },
    repose: { ...healerSpells['repose']!, free: true },

    psyche: { name: '心神風息', en: 'Psyche', cn: '心神风息', mark: '神', kind: 'ability', recast: 60 },
    kerachole: { name: '堅角清汁', en: 'Kerachole', cn: '坚角清汁', mark: '堅', kind: 'ability', recast: 30, lasts: 15, ...gall },
    ixochole: { name: '寄生清汁', en: 'Ixochole', cn: '寄生清汁', mark: '寄', kind: 'ability', recast: 30, ...gall },
    taurochole: { name: '白牛清汁', en: 'Taurochole', cn: '白牛清汁', mark: '牛', kind: 'ability', recast: 45, lasts: 15, ...gall, note: '減傷不和堅角清汁疊加' },
    druochole: { name: '靈橡清汁', en: 'Druochole', cn: '灵橡清汁', mark: '橡', kind: 'ability', recast: 1, ...gall },
    rhizomata: { name: '根素', en: 'Rhizomata', cn: '根素', mark: '根', kind: 'ability', recast: 90, gain: { gall: 1 } },
    kardia: { name: '心關', en: 'Kardia', cn: '心关', mark: '關', kind: 'ability', recast: 5 },
    soteria: { name: '拯救', en: 'Soteria', cn: '拯救', mark: '拯', kind: 'ability', recast: 60, lasts: 15 },
    physis2: { name: '自生II', en: 'Physis II', cn: '自生II', mark: '自', kind: 'ability', recast: 60, lasts: 15 },
    zoe: { name: '活化', en: 'Zoe', cn: '活化', mark: '活', kind: 'ability', recast: 90, lasts: 30 },
    pepsis: { name: '消化', en: 'Pepsis', cn: '消化', mark: '消', kind: 'ability', recast: 30, note: '對象身上要有自己的均衡盾' },
    krasis: { name: '混合', en: 'Krasis', cn: '混合', mark: '混', kind: 'ability', recast: 60, lasts: 10 },
    haima: { name: '輸血', en: 'Haima', cn: '输血', mark: '輸', kind: 'ability', recast: 120, lasts: 15 },
    panhaima: { name: '泛輸血', en: 'Panhaima', cn: '泛输血', mark: '泛', kind: 'ability', recast: 120, lasts: 15 },
    holos: { name: '整體論', en: 'Holos', cn: '整体论', mark: '整', kind: 'ability', recast: 120, lasts: 20 },
    philosophia: { name: '智慧之愛', en: 'Philosophia', cn: '智慧之爱', mark: '智', kind: 'ability', recast: 180, lasts: 20 },
    icarus: { name: '神翼', en: 'Icarus', cn: '神翼', mark: '翼', kind: 'ability', recast: 45 },
    ...healerRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [40, 52], hits: [], steps: readPlan(plan) },
};
