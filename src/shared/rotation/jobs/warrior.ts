import { readPlan } from '../plan';
import type { JobData, Now } from '../types';
import { tankRole, status } from './roles';

/** 60 GCDs: 原初的解放 every minute, the gauge saved for the group buffs. */
const plan = `
  heavy, maim, eye release infuriate, inner upheaval infuriate, inner onslaught onslaught, fell onslaught
  fell, fell wrath, rend, ruin, heavy, maim
  eye, heavy, maim, eye upheaval, heavy, maim
  path, fell infuriate, inner, heavy, maim, path
  heavy, maim, fell release, fell upheaval, fell, fell wrath infuriate
  inner, rend, ruin, eye, heavy, maim
  path, heavy, maim, fell upheaval, eye, heavy
  maim, path, heavy, maim, fell, path
  heavy, maim, fell release infuriate, inner upheaval onslaught, fell onslaught onslaught, fell
  fell wrath, rend, ruin, eye, heavy, maim
`;

/** The third free one turns the stacks into the next skill. */
const burst = (g: Now) => { if (g.n('pulse') === 3) { g.set('pulse', 0); g.set('wrathR', 1); } };

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/warrior/
 * 
 */
export const warrior: JobData = {
  id: 'warrior', name: '戰士', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  gauges: {
    beast: { name: '獸魂', unit: '點', max: 100, tone: 'cool' },
    tempest: status('戰場風暴', 30, 1, { stretch: 60 }), chaos: status('原初的混沌', 30), ir: status('原初的解放', 15, 3), pulse: status('原初的搏動', 30, 3),
    wrathR: status('原初的怒震預備', 30), rendR: status('蠻荒崩裂預備', 30), ruinR: status('盡毀預備', 20),
  },
  skills: {
    heavy: { name: '重劈', en: 'Heavy Swing', cn: '重劈', mark: '劈', kind: 'gcd', tone: 'main' },
    maim: { name: '凶殘裂', en: 'Maim', cn: '凶残裂', mark: '凶', kind: 'gcd', tone: 'main', after: ['heavy'], gain: { beast: 10 } },
    path: { name: '暴風斬', en: "Storm's Path", cn: '暴风斩', mark: '斬', kind: 'gcd', tone: 'main', after: ['maim'], gain: { beast: 20 } },
    eye: { name: '暴風碎', en: "Storm's Eye", cn: '暴风碎', mark: '碎', kind: 'gcd', tone: 'main', lasts: 30, after: ['maim'], gain: { beast: 10, tempest: 1 } },
    fell: { name: '裂石飛環', en: 'Fell Cleave', cn: '裂石飞环', mark: '石', kind: 'gcd', tone: 'second', free: true, cost: { beast: 50 }, paidBy: 'ir', paidGain: { pulse: 1 }, without: ['chaos'], quickens: { infuriate: 5 }, effect: burst },
    inner: { name: '狂魂', en: 'Inner Chaos', cn: '狂魂', mark: '狂', kind: 'gcd', tone: 'second', free: true, cost: { beast: 50, chaos: 1 }, quickens: { infuriate: 5 } },
    rend: { name: '蠻荒崩裂', en: 'Primal Rend', cn: '蛮荒崩裂', mark: '蠻', kind: 'gcd', tone: 'third', free: true, cost: { rendR: 1 }, gain: { ruinR: 1 } },
    ruin: { name: '盡毀', en: 'Primal Ruination', cn: '尽毁', mark: '盡', kind: 'gcd', tone: 'third', free: true, cost: { ruinR: 1 } },
    overpower: { name: '超壓斧', en: 'Overpower', cn: '超压斧', mark: '壓', kind: 'gcd', tone: 'main' },
    mythril: { name: '秘銀暴風', en: 'Mythril Tempest', cn: '秘银暴风', mark: '銀', kind: 'gcd', tone: 'main', lasts: 30, after: ['overpower'], gain: { beast: 20, tempest: 1 } },
    decimate: { name: '地毀人亡', en: 'Decimate', cn: '地毁人亡', mark: '毀', kind: 'gcd', tone: 'second', free: true, cost: { beast: 50 }, paidBy: 'ir', paidGain: { pulse: 1 }, without: ['chaos'], quickens: { infuriate: 5 }, effect: burst },
    cyclone: { name: '混沌旋風', en: 'Chaotic Cyclone', cn: '混沌旋风', mark: '混', kind: 'gcd', tone: 'second', free: true, cost: { beast: 50, chaos: 1 }, quickens: { infuriate: 5 } },
    tomahawk: { name: '飛斧', en: 'Tomahawk', cn: '飞斧', mark: '斧', kind: 'gcd', tone: 'main', free: true },

    release: { name: '原初的解放', en: 'Inner Release', cn: '原初的解放', mark: '解', kind: 'ability', recast: 60, lasts: 15, buff: true, gain: { ir: 3, rendR: 1 } },
    wrath: { name: '原初的怒震', en: 'Primal Wrath', cn: '原初的怒震', mark: '怒', kind: 'ability', recast: 1, cost: { wrathR: 1 }, note: '原初的解放期間打滿 3 次裂石飛環才有' },
    infuriate: { name: '戰嚎', en: 'Infuriate', cn: '战嚎', mark: '嚎', kind: 'ability', recast: 60, charges: 2, gain: { beast: 50, chaos: 1 }, note: '每用一次獸魂招式少 5 秒冷卻' },
    upheaval: { name: '動亂', en: 'Upheaval', cn: '动乱', mark: '動', kind: 'ability', recast: 30 },
    orogeny: { name: '群山隆起', en: 'Orogeny', cn: '群山隆起', mark: '山', kind: 'ability', recast: 30, pool: 'upheaval' },
    onslaught: { name: '猛攻', en: 'Onslaught', cn: '猛攻', mark: '攻', kind: 'ability', recast: 30, charges: 3 },
    bloodwhetting: { name: '原初的血氣', en: 'Bloodwhetting', cn: '原初的血气', mark: '血', kind: 'ability', recast: 25, lasts: 8 },
    nascent: { name: '原初的勇猛', en: 'Nascent Flash', cn: '原初的勇猛', mark: '勇', kind: 'ability', recast: 25, lasts: 8, pool: 'bloodwhetting' },
    thrill: { name: '戰慄', en: 'Thrill of Battle', cn: '战栗', mark: '慄', kind: 'ability', recast: 90, lasts: 10 },
    equilibrium: { name: '泰然自若', en: 'Equilibrium', cn: '泰然自若', mark: '泰', kind: 'ability', recast: 60, lasts: 15 },
    shake: { name: '擺脫', en: 'Shake It Off', cn: '摆脱', mark: '擺', kind: 'ability', recast: 90, lasts: 30 },
    damnation: { name: '戮罪', en: 'Damnation', cn: '戮罪', mark: '戮', kind: 'ability', recast: 120, lasts: 15 },
    holmgang: { name: '死鬥', en: 'Holmgang', cn: '死斗', mark: '死', kind: 'ability', recast: 240, lasts: 10 },
    defiance: { name: '守護', en: 'Defiance', cn: '守护', mark: '守', kind: 'ability', recast: 2 },
    ...tankRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [21, 44], hits: [], steps: readPlan(plan) },
};
