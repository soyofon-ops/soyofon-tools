import { readPlan } from '../plan';
import type { JobData } from '../types';

/** 63 GCDs: the damage spells in full, lilies spent as they come. A GCD first, then the abilities after it. */
const plan = `
  glare3, dia presence assize, glare4, glare4, glare4, glare3
  glare3, glare3, glare3, glare3, glare3, rapture
  glare3, glare3, dia, glare3, glare3, glare3
  glare3, rapture assize, glare3, glare3, glare3, glare3
  glare3, glare3, dia, rapture, misery, glare3
  glare3, glare3, glare3, glare3, glare3, rapture assize
  glare3, glare3, dia, glare3, glare3, glare3
  glare3, rapture, glare3, glare3, glare3, glare3
  glare3, glare3, dia, rapture presence assize, glare4, glare4
  glare4, misery, glare3, glare3, glare3, glare3
  glare3, rapture, glare3
`;

/*
 * Every number checked on 2026-12-25 against the official job page of the Traditional Chinese server, patch 7.3:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/whitemage/
 * Level 100, so replaced spells (閃耀, 醫濟, 神聖 ...) are left out. `lock` is not on that page; it is the usual feel at a low delay.
 */
export const whitemage: JobData = {
  id: 'whitemage', name: '白魔道士', mode: 'standard', source: '繁中服 7.3', gcdWord: '魔法',
  gauges: {
    lily: { name: '百合', unit: '朵', max: 3, every: 20, tone: 'cool' },
    blood: { name: '血百合', unit: '朵', max: 3, tone: 'warm' },
  },
  skills: {
    glare3: { name: '閃灼', en: 'Glare III', cn: '闪灼', mark: '灼', kind: 'gcd', tone: 'main', cast: 1.5 },
    dia: { name: '天輝', en: 'Dia', cn: '天辉', mark: '輝', kind: 'gcd', tone: 'main', lasts: 30 },
    glare4: { name: '閃颯', en: 'Glare IV', cn: '闪飒', mark: '颯', kind: 'gcd', tone: 'main', needs: { id: 'presence', within: 30, times: 3 } },
    misery: { name: '苦難之心', en: 'Afflatus Misery', cn: '苦难之心', mark: '苦', kind: 'gcd', tone: 'second', cost: { blood: 3 } },
    holy3: { name: '豪聖', en: 'Holy III', cn: '豪圣', mark: '聖', kind: 'gcd', tone: 'main', cast: 1.5 },
    solace: { name: '安慰之心', en: 'Afflatus Solace', cn: '安慰之心', mark: '安', kind: 'gcd', tone: 'second', cost: { lily: 1 }, gain: { blood: 1 } },
    rapture: { name: '狂喜之心', en: 'Afflatus Rapture', cn: '狂喜之心', mark: '狂', kind: 'gcd', tone: 'second', cost: { lily: 1 }, gain: { blood: 1 } },
    medica3: { name: '醫養', en: 'Medica III', cn: '医养', mark: '養', kind: 'gcd', tone: 'third', cast: 2, lasts: 15 },
    regen: { name: '再生', en: 'Regen', cn: '再生', mark: '再', kind: 'gcd', tone: 'third', lasts: 18 },
    cure2: { name: '中療傷', en: 'Cure II', cn: '救疗', mark: '中', kind: 'gcd', tone: 'third', cast: 2 },
    cure3: { name: '大療傷', en: 'Cure III', cn: '愈疗', mark: '大', kind: 'gcd', tone: 'third', cast: 2 },
    medica: { name: '醫治', en: 'Medica', cn: '医治', mark: '治', kind: 'gcd', tone: 'third', cast: 2 },
    cure: { name: '療傷', en: 'Cure', cn: '治疗', mark: '療', kind: 'gcd', tone: 'third', cast: 1.5 },
    raise: { name: '復活', en: 'Raise', cn: '复活', mark: '活', kind: 'gcd', tone: 'third', cast: 8 },
    esuna: { name: '復原', en: 'Esuna', cn: '康复', mark: '復', kind: 'gcd', tone: 'third' },
    repose: { name: '沉靜', en: 'Repose', cn: '沉静', mark: '靜', kind: 'gcd', tone: 'third', cast: 2.5 },

    presence: { name: '神速詠唱', en: 'Presence of Mind', cn: '神速咏唱', mark: '速', kind: 'ability', recast: 120, lasts: 15, haste: 0.2, buff: true },
    assize: { name: '法令', en: 'Assize', cn: '法令', mark: '令', kind: 'ability', recast: 40 },
    swiftcast: { name: '即刻詠唱', en: 'Swiftcast', cn: '即刻咏唱', mark: '刻', kind: 'ability', recast: 40, lasts: 10, instant: true, buff: true },
    thinair: { name: '無中生有', en: 'Thin Air', cn: '无中生有', mark: '無', kind: 'ability', recast: 60, charges: 2, lasts: 12, buff: true },
    tetra: { name: '神名', en: 'Tetragrammaton', cn: '神名', mark: '名', kind: 'ability', recast: 60, charges: 2 },
    benison: { name: '神祝禱', en: 'Divine Benison', cn: '神祝祷', mark: '禱', kind: 'ability', recast: 30, charges: 2, lasts: 15 },
    plenary: { name: '全大赦', en: 'Plenary Indulgence', cn: '全大赦', mark: '赦', kind: 'ability', recast: 60, lasts: 10 },
    asylum: { name: '庇護所', en: 'Asylum', cn: '庇护所', mark: '庇', kind: 'ability', recast: 90, lasts: 24 },
    aquaveil: { name: '水流幕', en: 'Aquaveil', cn: '水流幕', mark: '水', kind: 'ability', recast: 60, lasts: 8 },
    temperance: { name: '節制', en: 'Temperance', cn: '节制', mark: '節', kind: 'ability', recast: 120, lasts: 20 },
    caress: { name: '神愛撫', en: 'Divine Caress', cn: '神爱抚', mark: '愛', kind: 'ability', recast: 1, lasts: 10, needs: { id: 'temperance', within: 30 } },
    bell: { name: '禮儀之鈴', en: 'Liturgy of the Bell', cn: '礼仪之铃', mark: '鈴', kind: 'ability', recast: 180, lasts: 20 },
    benediction: { name: '天賜祝福', en: 'Benediction', cn: '天赐祝福', mark: '祝', kind: 'ability', recast: 180 },
    lucid: { name: '醒夢', en: 'Lucid Dreaming', cn: '醒梦', mark: '夢', kind: 'ability', recast: 60, lasts: 21 },
    surecast: { name: '沉穩詠唱', en: 'Surecast', cn: '沉稳咏唱', mark: '穩', kind: 'ability', recast: 120, lasts: 6 },
    rescue: { name: '營救', en: 'Rescue', cn: '营救', mark: '營', kind: 'ability', recast: 120 },
    shift: { name: '乙太變移', en: 'Aetherial Shift', cn: '以太变移', mark: '移', kind: 'ability', recast: 60 },
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [14, 25], hits: [], steps: readPlan(plan) },
};
