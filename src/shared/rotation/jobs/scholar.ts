import { readPlan } from '../plan';
import type { JobData } from '../types';
import { healerRole, healerSpells } from './roles';

/** 60 GCDs: damage in full. The burst takes six 吸取能量, the ones in between stand for whatever needs healing. */
const plan = `
  broil4 aetherflow, biolysis, broil4 chain, broil4 baneful, broil4 drain, broil4 drain
  broil4 drain, broil4 dissipation, broil4 drain, broil4 drain, broil4 drain, broil4
  broil4, biolysis, broil4, broil4, broil4, broil4
  broil4, broil4, broil4, broil4, broil4, broil4
  broil4 aetherflow, biolysis, broil4, broil4, broil4, broil4
  broil4, broil4, broil4, broil4 drain, broil4, broil4
  broil4, biolysis, broil4, broil4 drain, broil4, broil4
  broil4, broil4, broil4, broil4 drain, broil4, broil4
  broil4 aetherflow, biolysis, broil4 chain, broil4 baneful, broil4 drain, broil4 drain
  broil4 drain, broil4, broil4, broil4, broil4, broil4
`;

/*
 * Every number checked on 2026-12-26 against the official job page of the Traditional Chinese server:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/scholar/
 * Level 100, so replaced spells (死炎法, 士氣高揚之策 ...) are left out. The fairy is taken to be out from the start.
 */
export const scholar: JobData = {
  id: 'scholar', name: '學者', mode: 'standard', source: '繁中服 7.3', gcdWord: '魔法',
  gauges: {
    flow: { name: '超流', unit: '層', max: 3, tone: 'cool' },
    fairy: { name: '異想乙太', unit: '點', max: 100, tone: 'warm', quiet: true },
  },
  skills: {
    broil4: { name: '極炎法', en: 'Broil IV', cn: '极炎法', mark: '炎', kind: 'gcd', tone: 'main', cast: 1.5 },
    biolysis: { name: '蠱毒法', en: 'Biolysis', cn: '蛊毒法', mark: '蠱', kind: 'gcd', tone: 'main', lasts: 30 },
    ruin2: { name: '中毀滅', en: 'Ruin II', cn: '毁坏', mark: '毀', kind: 'gcd', tone: 'main' },
    artofwar2: { name: '裂陣法', en: 'Art of War II', cn: '裂阵法', mark: '裂', kind: 'gcd', tone: 'main' },
    adlo: { name: '鼓舞激勵之策', en: 'Adloquium', cn: '鼓舞激励之策', mark: '鼓', kind: 'gcd', tone: 'third', cast: 2, lasts: 30 },
    concitation: { name: '意氣軒昂之策', en: 'Concitation', cn: '意气轩昂之策', mark: '軒', kind: 'gcd', tone: 'third', cast: 2, lasts: 30 },
    manifestation: { name: '顯靈之章', en: 'Manifestation', cn: '显灵之章', mark: '顯', kind: 'gcd', tone: 'second', lasts: 30, needs: { id: 'seraphism', within: 20, times: Infinity } },
    accession: { name: '降臨之章', en: 'Accession', cn: '降临之章', mark: '臨', kind: 'gcd', tone: 'second', lasts: 30, needs: { id: 'seraphism', within: 20, times: Infinity } },
    physick: { name: '醫術', en: 'Physick', cn: '医术', mark: '醫', kind: 'gcd', tone: 'third', cast: 1.5 },
    eos: { name: '朝日召喚', en: 'Summon Eos', cn: '朝日召唤', mark: '召', kind: 'gcd', tone: 'third', cast: 1.5 },
    resurrection: { name: '復生', en: 'Resurrection', cn: '复生', mark: '生', kind: 'gcd', tone: 'third', cast: 8 },
    ...healerSpells,

    aetherflow: { name: '乙太超流', en: 'Aetherflow', cn: '以太超流', mark: '流', kind: 'ability', recast: 60, gain: { flow: 3 } },
    dissipation: { name: '轉化', en: 'Dissipation', cn: '转化', mark: '轉', kind: 'ability', recast: 180, lasts: 30, gain: { flow: 3 }, bars: ['whisper', 'illumination', 'blessing', 'pact', 'seraph', 'consolation', 'seraphism', 'eos'], note: '這段時間小仙女不在' },
    chain: { name: '連環計', en: 'Chain Stratagem', cn: '连环计', mark: '環', kind: 'ability', recast: 120, lasts: 20, buff: true },
    baneful: { name: '埋伏之毒', en: 'Baneful Impaction', cn: '埋伏之毒', mark: '伏', kind: 'ability', recast: 1, lasts: 15, needs: { id: 'chain', within: 30 } },
    drain: { name: '吸取能量', en: 'Energy Drain', cn: '能量吸收', mark: '吸', kind: 'ability', recast: 1, cost: { flow: 1 }, gain: { fairy: 10 } },
    recitation: { name: '秘策', en: 'Recitation', cn: '秘策', mark: '秘', kind: 'ability', recast: 60, lasts: 15, waives: ['adlo', 'concitation', 'indom', 'excog'], note: '下一次盾、不屈不撓或深謀遠慮不用超流，而且必定暴擊' },
    lustrate: { name: '生命活性法', en: 'Lustrate', cn: '生命活性法', mark: '活', kind: 'ability', recast: 1, cost: { flow: 1 }, gain: { fairy: 10 } },
    soil: { name: '野戰治療陣', en: 'Sacred Soil', cn: '野战治疗阵', mark: '陣', kind: 'ability', recast: 30, lasts: 15, cost: { flow: 1 }, gain: { fairy: 10 } },
    indom: { name: '不屈不撓之策', en: 'Indomitability', cn: '不屈不挠之策', mark: '屈', kind: 'ability', recast: 30, cost: { flow: 1 }, gain: { fairy: 10 } },
    excog: { name: '深謀遠慮之策', en: 'Excogitation', cn: '深谋远虑之策', mark: '謀', kind: 'ability', recast: 45, lasts: 45, cost: { flow: 1 }, gain: { fairy: 10 } },
    whisper: { name: '仙光的低語', en: 'Whispering Dawn', cn: '仙光的低语', mark: '低', kind: 'ability', recast: 60, lasts: 21 },
    illumination: { name: '異想的幻光', en: 'Fey Illumination', cn: '异想的幻光', mark: '幻', kind: 'ability', recast: 120, lasts: 20 },
    blessing: { name: '異想的祥光', en: 'Fey Blessing', cn: '异想的祥光', mark: '祥', kind: 'ability', recast: 60 },
    seraph: { name: '熾天召喚', en: 'Summon Seraph', cn: '炽天召唤', mark: '熾', kind: 'ability', recast: 120, lasts: 22, bars: ['blessing', 'pact', 'dissipation', 'seraphism'], note: '這段時間由熾天使代替小仙女' },
    consolation: { name: '慰藉', en: 'Consolation', cn: '慰藉', mark: '慰', kind: 'ability', recast: 30, charges: 2, lasts: 30, needs: { id: 'seraph', within: 22, times: 2 } },
    seraphism: { name: '熾天附體', en: 'Seraphism', cn: '炽天附体', mark: '附', kind: 'ability', recast: 180, lasts: 20, buff: true, bars: ['dissipation', 'adlo', 'concitation'], note: '盾法術換成顯靈之章和降臨之章' },
    // it goes on costing 10 while it is kept up; the plan only asks for the first 10
    pact: { name: '乙太契約', en: 'Aetherpact', cn: '以太契约', mark: '契', kind: 'ability', recast: 3, cost: { fairy: 10 }, note: '連著的時候會一直扣' },
    dissolve: { name: '融光解除', en: 'Dissolve Union', cn: '融光解除', mark: '解', kind: 'ability', recast: 1, needs: { id: 'pact', within: Infinity } },
    deploy: { name: '展開戰術', en: 'Deployment Tactics', cn: '展开战术', mark: '展', kind: 'ability', recast: 90, note: '對象身上要有鼓舞' },
    emergency: { name: '應急戰術', en: 'Emergency Tactics', cn: '应急战术', mark: '急', kind: 'ability', recast: 15, lasts: 15 },
    protraction: { name: '生命回生法', en: 'Protraction', cn: '生命回生法', mark: '回', kind: 'ability', recast: 60, lasts: 10 },
    expedient: { name: '疾風怒濤之計', en: 'Expedient', cn: '疾风怒涛之计', mark: '疾', kind: 'ability', recast: 120, lasts: 20 },
    ...healerRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [25, 36], hits: [], steps: readPlan(plan) },
};
