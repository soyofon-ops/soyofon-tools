import type { Gauge, SkillSet } from '../types';

/** A status: not drawn, only known. Without a time it stays until it is used. */
export const status = (name: string, lasts?: number, max = 1, more: Partial<Gauge> = {}): Gauge => ({ name, unit: '層', max, tone: 'cool', hidden: true, quiet: true, ...(lasts ? { lasts } : {}), ...more });


/** Role abilities. Checked with the job pages. */
export const healerRole: SkillSet = {
  swiftcast: { name: '即刻詠唱', en: 'Swiftcast', cn: '即刻咏唱', mark: '刻', kind: 'ability', recast: 40, lasts: 10, instant: true, buff: true },
  lucid: { name: '醒夢', en: 'Lucid Dreaming', cn: '醒梦', mark: '夢', kind: 'ability', recast: 60, lasts: 21 },
  surecast: { name: '沉穩詠唱', en: 'Surecast', cn: '沉稳咏唱', mark: '穩', kind: 'ability', recast: 120, lasts: 6 },
  rescue: { name: '營救', en: 'Rescue', cn: '营救', mark: '營', kind: 'ability', recast: 120 },
};
export const healerSpells: SkillSet = {
  esuna: { name: '復原', en: 'Esuna', cn: '康复', mark: '復', kind: 'gcd', tone: 'third' },
  repose: { name: '沉靜', en: 'Repose', cn: '沉静', mark: '靜', kind: 'gcd', tone: 'third', cast: 2.5 },
};

export const casterRole: SkillSet = {
  addle: { name: '昏亂', en: 'Addle', cn: '昏乱', mark: '昏', kind: 'ability', recast: 90, lasts: 15 },
  swiftcast: healerRole['swiftcast']!, lucid: healerRole['lucid']!, surecast: healerRole['surecast']!,
};
export const casterSpells: SkillSet = { sleep: { name: '催眠', en: 'Sleep', cn: '催眠', mark: '眠', kind: 'gcd', tone: 'third', cast: 2.5 } };

const armsLength: SkillSet = { armslength: { name: '親疏自行', en: "Arm's Length", cn: '亲疏自行', mark: '親', kind: 'ability', recast: 120, lasts: 6 } };
const secondWind: SkillSet = { secondwind: { name: '內丹', en: 'Second Wind', cn: '内丹', mark: '內', kind: 'ability', recast: 120 } };
export const tankRole: SkillSet = {
  rampart: { name: '鐵壁', en: 'Rampart', cn: '铁壁', mark: '鐵', kind: 'ability', recast: 90, lasts: 20 },
  reprisal: { name: '雪仇', en: 'Reprisal', cn: '雪仇', mark: '仇', kind: 'ability', recast: 60, lasts: 15 },
  ...armsLength,
  provoke: { name: '挑釁', en: 'Provoke', cn: '挑衅', mark: '挑', kind: 'ability', recast: 30 },
  shirk: { name: '退避', en: 'Shirk', cn: '退避', mark: '退', kind: 'ability', recast: 120 },
  interject: { name: '插言', en: 'Interject', cn: '插言', mark: '插', kind: 'ability', recast: 30 },
  lowblow: { name: '下踢', en: 'Low Blow', cn: '下踢', mark: '踢', kind: 'ability', recast: 25 },
};
export const meleeRole: SkillSet = {
  truenorth: { name: '真北', en: 'True North', cn: '真北', mark: '真', kind: 'ability', recast: 45, charges: 2, lasts: 10 },
  feint: { name: '牽制', en: 'Feint', cn: '牵制', mark: '牽', kind: 'ability', recast: 90, lasts: 15 },
  ...secondWind,
  bloodbath: { name: '浴血', en: 'Bloodbath', cn: '浴血', mark: '浴', kind: 'ability', recast: 90, lasts: 20 },
  ...armsLength,
  legsweep: { name: '掃腿', en: 'Leg Sweep', cn: '扫腿', mark: '掃', kind: 'ability', recast: 40 },
};
export const rangedRole: SkillSet = {
  ...secondWind, ...armsLength,
  headgraze: { name: '傷頭', en: 'Head Graze', cn: '伤头', mark: '頭', kind: 'ability', recast: 30 },
  leggraze: { name: '傷腿', en: 'Leg Graze', cn: '伤腿', mark: '腿', kind: 'ability', recast: 30, lasts: 10 },
  footgraze: { name: '傷足', en: 'Foot Graze', cn: '伤足', mark: '足', kind: 'ability', recast: 30, lasts: 10 },
  peloton: { name: '速行', en: 'Peloton', cn: '速行', mark: '速', kind: 'ability', recast: 5, lasts: 30, note: '進入戰鬥就結束' },
};
