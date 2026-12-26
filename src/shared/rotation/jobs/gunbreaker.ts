import { readPlan } from '../plan';
import type { JobData } from '../types';
import { tankRole, status } from './roles';

/** 60 GCDs: the whole 無情 in every minute. */
const plan = `
  keen, brutal, solid nomercy bow, gnashing rip bloodfest, savage tear blasting, wicked gouge
  double, sonic, reign, noble, lion, keen
  brutal, solid, burst hyper, gnashing rip, savage tear blasting, wicked gouge
  keen, brutal, solid, keen, brutal, solid
  keen, brutal, burst nomercy hyper, gnashing rip bow, savage tear blasting, wicked gouge
  double, sonic, solid, burst hyper, keen, brutal
  solid, keen, brutal, gnashing rip, savage tear blasting, wicked gouge
  solid, keen, brutal, solid, keen, brutal
  solid, keen, brutal nomercy, burst hyper bow, gnashing rip blasting, savage tear
  wicked gouge, double bloodfest, sonic, reign, noble, lion
`;

/*
 * Checked on 2026-12-26 against the official job page of the Traditional Chinese server, patch 7.3, level 100:
 * https://www.ffxiv.com.tw/web/intro/guide/battle/gunbreaker/
 * The page names 晶壤 as the price of four skills without a number; it is one each since patch 7.2.
 */
export const gunbreaker: JobData = {
  id: 'gunbreaker', name: '絕槍戰士', mode: 'standard', source: '繁中服 7.3', gcdWord: '戰技',
  gauges: {
    round: { name: '晶壤', unit: '階', max: 3, tone: 'cool' },
    sonicR: status('音速破預備', 30), savageR: status('猛獸爪', 30), wickedR: status('凶禽爪', 30), reignR: status('心有靈獅', 30), nobleR: status('支配之心', 30), lionR: status('終結之心', 30),
    ripR: status('撕喉預備', 10, 1, { brief: true }), tearR: status('裂膛預備', 10, 1, { brief: true }), gougeR: status('穿目預備', 10, 1, { brief: true }), hyperR: status('超高速預備', 10, 1, { brief: true }), razeR: status('命運之印預備', 10, 1, { brief: true }),
  },
  skills: {
    keen: { name: '利刃斬', en: 'Keen Edge', cn: '利刃斩', mark: '利', kind: 'gcd', tone: 'main' },
    brutal: { name: '殘暴彈', en: 'Brutal Shell', cn: '残暴弹', mark: '殘', kind: 'gcd', tone: 'main', after: ['keen'] },
    solid: { name: '迅連斬', en: 'Solid Barrel', cn: '迅连斩', mark: '迅', kind: 'gcd', tone: 'main', after: ['brutal'], gain: { round: 1 } },
    burst: { name: '爆發擊', en: 'Burst Strike', cn: '爆发击', mark: '爆', kind: 'gcd', tone: 'second', free: true, cost: { round: 1 }, gain: { hyperR: 1 } },
    sonic: { name: '音速破', en: 'Sonic Break', cn: '音速破', mark: '音', kind: 'gcd', tone: 'second', free: true, lasts: 30, cost: { sonicR: 1 } },
    gnashing: { name: '烈牙', en: 'Gnashing Fang', cn: '烈牙', mark: '烈', kind: 'gcd', tone: 'second', free: true, cool: 30, cost: { round: 1 }, gain: { ripR: 1, savageR: 1 } },
    savage: { name: '猛獸爪', en: 'Savage Claw', cn: '猛兽爪', mark: '猛', kind: 'gcd', tone: 'second', free: true, cost: { savageR: 1 }, gain: { tearR: 1, wickedR: 1 } },
    wicked: { name: '凶禽爪', en: 'Wicked Talon', cn: '凶禽爪', mark: '凶', kind: 'gcd', tone: 'second', free: true, cost: { wickedR: 1 }, gain: { gougeR: 1 } },
    double: { name: '倍攻', en: 'Double Down', cn: '倍攻', mark: '倍', kind: 'gcd', tone: 'second', free: true, cool: 60, cost: { round: 1 } },
    reign: { name: '崛起之心', en: 'Reign of Beasts', cn: '崛起之心', mark: '崛', kind: 'gcd', tone: 'third', free: true, cost: { reignR: 1 }, gain: { nobleR: 1 } },
    noble: { name: '支配之心', en: 'Noble Blood', cn: '支配之心', mark: '支', kind: 'gcd', tone: 'third', free: true, cost: { nobleR: 1 }, gain: { lionR: 1 } },
    lion: { name: '終結之心', en: 'Lion Heart', cn: '终结之心', mark: '終', kind: 'gcd', tone: 'third', free: true, cost: { lionR: 1 } },
    slice: { name: '惡魔切', en: 'Demon Slice', cn: '恶魔切', mark: '切', kind: 'gcd', tone: 'main' },
    slaughter: { name: '惡魔殺', en: 'Demon Slaughter', cn: '恶魔杀', mark: '殺', kind: 'gcd', tone: 'main', after: ['slice'], gain: { round: 1 } },
    fated: { name: '命運之環', en: 'Fated Circle', cn: '命运之环', mark: '環', kind: 'gcd', tone: 'second', free: true, cost: { round: 1 }, gain: { razeR: 1 } },
    lightning: { name: '雷電彈', en: 'Lightning Shot', cn: '雷电弹', mark: '雷', kind: 'gcd', tone: 'main', free: true },

    nomercy: { name: '無情', en: 'No Mercy', cn: '无情', mark: '無', kind: 'ability', recast: 60, lasts: 20, buff: true, gain: { sonicR: 1 } },
    bloodfest: { name: '血壤', en: 'Bloodfest', cn: '血壤', mark: '壤', kind: 'ability', recast: 120, gain: { round: 3, reignR: 1 } },
    blasting: { name: '爆破領域', en: 'Blasting Zone', cn: '爆破领域', mark: '域', kind: 'ability', recast: 30 },
    bow: { name: '弓形衝波', en: 'Bow Shock', cn: '弓形冲波', mark: '弓', kind: 'ability', recast: 60, lasts: 15 },
    rip: { name: '撕喉', en: 'Jugular Rip', cn: '撕喉', mark: '撕', kind: 'ability', recast: 1, cost: { ripR: 1 } },
    tear: { name: '裂膛', en: 'Abdomen Tear', cn: '裂膛', mark: '膛', kind: 'ability', recast: 1, cost: { tearR: 1 } },
    gouge: { name: '穿目', en: 'Eye Gouge', cn: '穿目', mark: '穿', kind: 'ability', recast: 1, cost: { gougeR: 1 } },
    hyper: { name: '超高速', en: 'Hypervelocity', cn: '超高速', mark: '超', kind: 'ability', recast: 1, cost: { hyperR: 1 } },
    raze: { name: '命運之印', en: 'Fated Brand', cn: '命运之印', mark: '印', kind: 'ability', recast: 1, cost: { razeR: 1 } },
    trajectory: { name: '彈道', en: 'Trajectory', cn: '弹道', mark: '彈', kind: 'ability', recast: 30, charges: 2 },
    corundum: { name: '剛玉之心', en: 'Heart of Corundum', cn: '刚玉之心', mark: '玉', kind: 'ability', recast: 25, lasts: 8 },
    nebula: { name: '大星雲', en: 'Great Nebula', cn: '大星云', mark: '雲', kind: 'ability', recast: 120, lasts: 15 },
    camouflage: { name: '偽裝', en: 'Camouflage', cn: '伪装', mark: '偽', kind: 'ability', recast: 90, lasts: 20 },
    aurora: { name: '極光', en: 'Aurora', cn: '极光', mark: '光', kind: 'ability', recast: 60, charges: 2, lasts: 18 },
    light: { name: '光之心', en: 'Heart of Light', cn: '光之心', mark: '心', kind: 'ability', recast: 90, lasts: 15 },
    superbolide: { name: '超火流星', en: 'Superbolide', cn: '超火流星', mark: '流', kind: 'ability', recast: 360, lasts: 10 },
    royalguard: { name: '王家之盾', en: 'Royal Guard', cn: '王家之盾', mark: '盾', kind: 'ability', recast: 2 },
    ...tankRole,
  },
  sample: { name: '木人兩分半', gcd: 2.5, loop: [27, 50], hits: [], steps: readPlan(plan) },
};
