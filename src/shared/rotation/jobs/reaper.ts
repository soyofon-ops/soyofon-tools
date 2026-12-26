import { readPlan } from '../plan';
import type { JobData } from '../types';
import { meleeRole, status } from './roles';

/** 66 GCDs: two 夜遊魂衣 in every two-minute burst. */
const plan = `
  sod, soulslice, soulslice circle gluttony, xgibbet stalk, xgallows, harvest enshroud sacrificium
  void, cross lslice, void, cross lslice, communio, perfectio
  slice, sod, waxing, soulslice stalk, gibbet, infernal
  slice, waxing stalk, gallows, infernal, slice, waxing
  infernal, sod, slice, soulslice stalk, gibbet enshroud sacrificium, void
  cross lslice, void, cross lslice, communio gluttony, xgallows, xgibbet
  waxing, infernal, slice, sod, waxing, soulslice stalk
  gallows, infernal stalk, gibbet, moon, slice, waxing
  infernal, slice, waxing stalk, gallows, sod, sod
  soulslice circle enshroud, void sacrificium, cross lslice, void, cross lslice, communio gluttony
  xgibbet, xgallows, harvest enshroud sacrificium, void, cross lslice, void
`;

/** What cannot be used in 夜遊魂衣. */
const out = { without: ['lemure'] };

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/reaper/
 * 死亡祭品 depends on the group; one is enough to use 大豐收. 播魂種 is used before the pull.
 */
export const reaper: JobData = {
  id: 'reaper', name: '奪魂者', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  gauges: {
    soul: { name: '靈魂', unit: '點', max: 100, tone: 'warm' }, shroud: { name: '魂衣', unit: '點', max: 100, tone: 'cool' },
    lemure: { name: '夜遊魂', unit: '階', max: 5, lasts: 30, tone: 'cool' }, void: { name: '虛無魂', unit: '階', max: 5, lasts: 30, tone: 'warm', quiet: true },
    design: status('死亡烙印', 30, 1, { stretch: 60 }), reaver: status('妖異之鐮', 30, 1, { brief: true }), exec: status('處刑人', 30, 2, { brief: true }), sacR: status('祭牲預備', 30),
    offer: status('死亡祭品', 30), rite: status('死亡祭祀', 6), hostR: status('夜遊魂衣預備', 30), occulta: status('補完', 30), perfR: status('完人預備', 30), sown: status('播魂種', 0, 1, { start: 1 }), harpeR: status('勾刃效果提高', 10),
  },
  skills: {
    slice: { name: '切割', en: 'Slice', cn: '切割', mark: '切', kind: 'gcd', tone: 'main', ...out, gain: { soul: 10 } },
    waxing: { name: '增盈切割', en: 'Waxing Slice', cn: '增盈切割', mark: '盈', kind: 'gcd', tone: 'main', ...out, after: ['slice'], gain: { soul: 10 } },
    infernal: { name: '地獄切割', en: 'Infernal Slice', cn: '地狱切割', mark: '獄', kind: 'gcd', tone: 'main', ...out, after: ['waxing'], gain: { soul: 10 } },
    sod: { name: '死亡之影', en: 'Shadow of Death', cn: '死亡之影', mark: '影', kind: 'gcd', tone: 'main', free: true, lasts: 30, gain: { design: 1 } },
    soulslice: { name: '靈魂切片', en: 'Soul Slice', cn: '灵魂切片', mark: '片', kind: 'gcd', tone: 'main', ...out, free: true, cool: 30, charges: 2, gain: { soul: 50 } },
    gibbet: { name: '絞決', en: 'Gibbet', cn: '绞决', mark: '絞', kind: 'gcd', tone: 'second', ...out, free: true, cost: { reaver: 1 }, gain: { shroud: 10 }, note: '側面' },
    gallows: { name: '縊殺', en: 'Gallows', cn: '缢杀', mark: '縊', kind: 'gcd', tone: 'second', ...out, free: true, cost: { reaver: 1 }, gain: { shroud: 10 }, note: '背面' },
    xgibbet: { name: '絞決處刑', en: "Executioner's Gibbet", cn: '绞决处刑', mark: '決', kind: 'gcd', tone: 'second', ...out, free: true, cost: { exec: 1 }, gain: { shroud: 10 }, note: '側面' },
    xgallows: { name: '縊殺處刑', en: "Executioner's Gallows", cn: '缢杀处刑', mark: '殺', kind: 'gcd', tone: 'second', ...out, free: true, cost: { exec: 1 }, gain: { shroud: 10 }, note: '背面' },
    void: { name: '虛無收割', en: 'Void Reaping', cn: '虚无收割', mark: '虛', kind: 'gcd', tone: 'third', free: true, recast: 1.5, cost: { lemure: 1 }, gain: { void: 1 } },
    cross: { name: '交錯收割', en: 'Cross Reaping', cn: '交错收割', mark: '錯', kind: 'gcd', tone: 'third', free: true, recast: 1.5, cost: { lemure: 1 }, gain: { void: 1 } },
    communio: { name: '團契', en: 'Communio', cn: '团契', mark: '團', kind: 'gcd', tone: 'third', free: true, cast: 1.3, want: { lemure: 1 }, effect: (g) => { for (const x of ['lemure', 'void', 'sacR']) g.set(x, 0); if (g.n('occulta')) { g.set('occulta', 0); g.set('perfR', 1); } }, note: '結束夜遊魂衣' },
    perfectio: { name: '完人', en: 'Perfectio', cn: '完人', mark: '完', kind: 'gcd', tone: 'third', free: true, cost: { perfR: 1 }, note: '大豐收之後的團契才會給' },
    harvest: { name: '大豐收', en: 'Plentiful Harvest', cn: '大丰收', mark: '豐', kind: 'gcd', tone: 'second', ...out, free: true, cost: { offer: 1 }, without: ['rite', 'lemure'], gain: { hostR: 1, occulta: 1 } },
    moon: { name: '收穫月', en: 'Harvest Moon', cn: '收获月', mark: '月', kind: 'gcd', tone: 'main', free: true, cost: { sown: 1 } },
    harpe: { name: '勾刃', en: 'Harpe', cn: '勾刃', mark: '勾', kind: 'gcd', tone: 'main', free: true, cast: 1.3, fast: ['harpeR'], gain: { soul: 10 } },
    sow: { name: '播魂種', en: 'Soulsow', cn: '播魂种', mark: '種', kind: 'gcd', tone: 'main', free: true, cast: 5, gain: { sown: 1 }, note: '沒在戰鬥時不用詠唱' },
    whorl: { name: '死亡之渦', en: 'Whorl of Death', cn: '死亡之涡', mark: '渦', kind: 'gcd', tone: 'main', free: true, lasts: 30, gain: { design: 1 } },
    spinning: { name: '旋轉切割', en: 'Spinning Scythe', cn: '旋转切割', mark: '旋', kind: 'gcd', tone: 'main', ...out, gain: { soul: 10 } },
    nightmare: { name: '惡夢切割', en: 'Nightmare Scythe', cn: '恶梦切割', mark: '惡', kind: 'gcd', tone: 'main', ...out, after: ['spinning'], gain: { soul: 10 } },
    soulscythe: { name: '靈魂鐮刀', en: 'Soul Scythe', cn: '灵魂镰刀', mark: '鐮', kind: 'gcd', tone: 'main', ...out, free: true, cool: 30, charges: 2, pool: 'soulslice', gain: { soul: 50 } },
    guillotine: { name: '斷首', en: 'Guillotine', cn: '断首', mark: '斷', kind: 'gcd', tone: 'second', ...out, free: true, cost: { reaver: 1 }, gain: { shroud: 10 } },
    xguillotine: { name: '斷首處刑', en: "Executioner's Guillotine", cn: '断首处刑', mark: '首', kind: 'gcd', tone: 'second', ...out, free: true, cost: { exec: 1 }, gain: { shroud: 10 } },
    grim: { name: '陰冷收割', en: 'Grim Reaping', cn: '阴冷收割', mark: '冷', kind: 'gcd', tone: 'third', free: true, recast: 1.5, cost: { lemure: 1 }, gain: { void: 1 } },

    stalk: { name: '隱匿揮割', en: 'Blood Stalk', cn: '隐匿挥割', mark: '隱', kind: 'ability', recast: 1, ...out, cost: { soul: 50 }, gain: { reaver: 1 }, note: '會變成絞決爪或縊殺爪' },
    gluttony: { name: '暴食', en: 'Gluttony', cn: '暴食', mark: '暴', kind: 'ability', recast: 60, ...out, cost: { soul: 50 }, gain: { exec: 2 } },
    enshroud: { name: '夜遊魂衣', en: 'Enshroud', cn: '夜游魂衣', mark: '衣', kind: 'ability', recast: 5, ...out, cost: { shroud: 50 }, paidBy: 'hostR', gain: { lemure: 5, sacR: 1 } },
    lslice: { name: '夜遊魂切割', en: "Lemure's Slice", cn: '夜游魂切割', mark: '夜', kind: 'ability', recast: 1, cost: { void: 2 } },
    sacrificium: { name: '祭牲', en: 'Sacrificium', cn: '祭牲', mark: '牲', kind: 'ability', recast: 1, want: { lemure: 1 }, cost: { sacR: 1 } },
    circle: { name: '神秘環', en: 'Arcane Circle', cn: '神秘环', mark: '環', kind: 'ability', recast: 120, lasts: 20, buff: true, gain: { offer: 1, rite: 1 } },
    swathe: { name: '束縛揮割', en: 'Grim Swathe', cn: '束缚挥割', mark: '束', kind: 'ability', recast: 1, pool: 'stalk', ...out, cost: { soul: 50 }, gain: { reaver: 1 } },
    lscythe: { name: '夜遊魂收割', en: "Lemure's Scythe", cn: '夜游魂收割', mark: '收', kind: 'ability', recast: 1, pool: 'lslice', cost: { void: 2 } },
    crest: { name: '神秘紋', en: 'Arcane Crest', cn: '神秘纹', mark: '紋', kind: 'ability', recast: 30, lasts: 5 },
    ingress: { name: '地獄入境', en: "Hell's Ingress", cn: '地狱入境', mark: '入', kind: 'ability', recast: 20, lasts: 10, gain: { harpeR: 1 } },
    egress: { name: '地獄出境', en: "Hell's Egress", cn: '地狱出境', mark: '出', kind: 'ability', recast: 20, lasts: 10, pool: 'ingress', gain: { harpeR: 1 } },
    ...meleeRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [12, 37], hits: [], steps: readPlan(plan) },
};
