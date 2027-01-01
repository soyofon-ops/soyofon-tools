import { describe, expect, it } from 'vitest';
import { attackName } from '../src/shared/mitigation/attacks';
import { changeJob, coverOf, leftAfter, openAt, placeBefore, reached, readClock, stack, whyNot } from '../src/shared/mitigation/calc';
import { cleanFile, emptyTeam, kindOf, lastOf, levelFor } from '../src/shared/mitigation/file';
import { readAddress, readFight, readFights, seats } from '../src/shared/mitigation/fflogs';
import { mitigationNamed, mitigationsOf } from '../src/shared/mitigation/skills';
import type { Hit, Timeline } from '../src/shared/mitigation/types';
import { JOBS } from '../src/shared/rotation/jobs';

const JOB = ['warrior', 'paladin', 'whitemage', 'scholar', 'samurai', 'monk', 'dancer', 'pictomancer'];
const hit = (t: number, kind: Hit['kind'] = 'aoe', taken: Hit['taken'] = Array(8).fill(80_000)): Hit => ({ id: `h${t}`, t, name: '全體攻擊', kind, damage: 80_000, taken });
const timeline = (uses: [number, string, number][], hits: Hit[] = []): Timeline => ({ id: 't', level: 'level-1', name: '測試', from: 'hand', source: '', changed: 0, length: 300, team: JOB.map((job) => ({ job, hp: 200_000 })), hits, uses: uses.map(([who, skill, t], i) => ({ id: `u${i}`, who, skill, t })) });
const kits = JOB.map((j) => mitigationsOf(j));

describe('the mitigation of the jobs', () => {
  it('has some for every job, all with a time and a cooldown', () => {
    for (const job of Object.keys(JOBS)) {
      const mine = mitigationsOf(job);
      expect(mine.length, job).toBeGreaterThan(0);
      for (const m of mine) { expect(m.lasts, `${job} ${m.id}`).toBeGreaterThan(0); expect(m.recast, `${job} ${m.id}`).toBeGreaterThan(0); }
    }
  });
  it('uses the values the user changed in the planner', () => {
    expect(mitigationsOf('warrior', { warrior: { changed: { shake: { recast: 80 } }, own: {} } }).find((m) => m.id === 'shake')!.recast).toBe(80);
  });
  it('knows a cast by its name in three languages, and at lower levels', () => {
    for (const n of ['擺脫', '摆脱', 'Shake It Off']) expect(mitigationNamed('warrior', n)).toBe('shake');
    expect(mitigationNamed('paladin', 'Sentinel')).toBe('guardian');
    expect(mitigationNamed('paladin', 'Shake It Off')).toBeNull();
    expect(mitigationNamed('paladin', '')).toBeNull();
  });
});

describe('what covers a hit', () => {
  const names = (tl: Timeline, h: Hit) => coverOf(tl, h, kits).map((c) => c.skill.id);
  it('counts from the press until the effect ends', () => {
    const tl = timeline([[0, 'reprisal', 10]]);
    expect(names(tl, hit(9.9))).toEqual([]);
    expect(names(tl, hit(10))).toEqual(['reprisal']);
    expect(names(tl, hit(24.9))).toEqual(['reprisal']);
    expect(names(tl, hit(25))).toEqual([]);
  });
  it('leaves out what protects one person when everyone is hit, and the other tank when one tank is', () => {
    const tl = timeline([[0, 'damnation', 0], [1, 'guardian', 0], [2, 'temperance', 0], [2, 'benison', 0]]);
    expect(names(tl, hit(5))).toEqual(['temperance']);
    expect(names(tl, hit(5, 'tank', [190_000, ...Array(7).fill(null)]))).toEqual(['damnation', 'temperance', 'benison']);
  });
  it('counts what one person was given only when that one is hit', () => {
    const buster = hit(5, 'tank', [190_000, ...Array(7).fill(null)]);
    const given = (to?: number) => { const tl = timeline([[2, 'benison', 0]]); return names({ ...tl, uses: tl.uses.map((u) => ({ ...u, ...(to === undefined ? {} : { to }) })) }, buster); };
    expect([given(0), given(1), given()]).toEqual([['benison'], [], ['benison']]);
  });
  it('counts an effect that does not add up only once', () => {
    expect(names(timeline([[4, 'feint', 0], [5, 'feint', 3]]), hit(5))).toEqual(['feint']);
  });
});

it('takes the damage off a full health bar', () => {
  const tl = timeline([]);
  expect(leftAfter(tl, hit(1), 0)).toBe(120_000);
  expect(leftAfter(tl, hit(1, 'tank', [190_000, ...Array(7).fill(null)]), 1)).toBe(200_000);
  expect(leftAfter(tl, hit(1, 'aoe', Array(8).fill(999_999)), 0)).toBe(0);
  expect(leftAfter({ ...tl, team: emptyTeam() }, hit(1), 0)).toBeNull();
});

describe('a moment of the timeline', () => {
  it('has what is running then, with the seconds that are left', () => {
    const tl = timeline([[2, 'benison', 12], [0, 'reprisal', 10]]);
    const at = (t: number) => openAt(tl, t, kits).map((o) => [o.skill.id, o.rest]);
    expect(at(9.9)).toEqual([]);
    expect(at(10)).toEqual([['reprisal', 15]]);
    expect(at(13)).toEqual([['reprisal', 12], ['benison', 14]]);
    expect(at(25)).toEqual([['benison', 2]]);
    expect(at(27)).toEqual([]);
  });
  it('belongs to the attack that came last, and to the first one before any did', () => {
    const hits = [hit(10), hit(20)];
    expect([0, 10, 19.9, 20, 99].map((t) => reached(hits, t)!.t)).toEqual([10, 10, 10, 20, 20]);
    expect(reached([], 5)).toBeUndefined();
  });
});

describe('cooldowns', () => {
  it('refuses a skill that is not ready, and says when it is', () => {
    const tl = timeline([[0, 'reprisal', 10]]);
    expect(whyNot(tl, kits, 0, 'reprisal', 69)).toBe('雪仇在 1:10 才冷卻好。');
    expect(whyNot(tl, kits, 0, 'reprisal', 70)).toBeNull();
    expect(whyNot(tl, kits, 1, 'reprisal', 20)).toBeNull();
  });
  it('refuses a place that makes a later press impossible', () => {
    expect(whyNot(timeline([[0, 'reprisal', 100]]), kits, 0, 'reprisal', 60)).toBe('放在這裡，1:40 那次雪仇會來不及冷卻。');
  });
  it('does not blame a new press for one in a log that was early already', () => {
    expect(whyNot(timeline([[0, 'reprisal', 100], [0, 'reprisal', 110]]), kits, 0, 'reprisal', 0)).toBeNull();
  });
  it('knows charges, shared cooldowns, and what has to come before', () => {
    const benison = timeline([[2, 'benison', 0]]);
    expect(whyNot(benison, kits, 2, 'benison', 1)).toBeNull();
    expect(whyNot(timeline([[2, 'benison', 0], [2, 'benison', 1]]), kits, 2, 'benison', 20)).toBe('神祝禱在 0:30 才冷卻好。');
    expect(whyNot(timeline([[0, 'bloodwhetting', 0]]), kits, 0, 'nascent', 10)).toContain('原初的勇猛在 0:25');
    expect(whyNot(timeline([]), kits, 2, 'caress', 10)).toContain('要先用節制');
    expect(whyNot(timeline([[2, 'temperance', 0]]), kits, 2, 'caress', 10)).toBeNull();
    expect(whyNot(timeline([[2, 'temperance', 0], [2, 'caress', 5]]), kits, 2, 'caress', 10)).toContain('已經用過了');
  });
  it('lets a press move over its own old place', () => {
    expect(whyNot(timeline([[0, 'reprisal', 10]]), kits, 0, 'reprisal', 15, 'u0')).toBeNull();
  });
  it('puts a skill right before the hit, later if it is only just ready', () => {
    expect(placeBefore(timeline([]), kits, 0, 'reprisal', hit(30))).toEqual({ t: 28 });
    expect(placeBefore(timeline([[0, 'reprisal', 0]]), kits, 0, 'reprisal', hit(60))).toEqual({ t: 60 });
    expect(placeBefore(timeline([]), kits, 0, 'reprisal', hit(1))).toEqual({ t: 0 });
    expect(placeBefore(timeline([[0, 'reprisal', 0]]), kits, 0, 'reprisal', hit(40))).toEqual({ why: '雪仇在 1:00 才冷卻好。' });
  });
});

it('keeps only what both jobs have when a job is changed', () => {
  const tl = timeline([[0, 'reprisal', 0], [0, 'shake', 5], [1, 'veil', 5]]);
  const r = changeJob(tl, 0, 'darkknight', mitigationsOf('darkknight'));
  expect(r.kept).toEqual(['雪仇']);
  expect(r.lost).toBe(1);
  expect(r.timeline.uses.map((u) => u.skill)).toEqual(['reprisal', 'veil']);
  expect(r.timeline.team[0]).toEqual({ job: 'darkknight', hp: 200_000 });
  expect(changeJob(tl, 0, null, []).timeline.uses.map((u) => u.skill)).toEqual(['veil']);
  expect(tl.uses.length).toBe(3);
});

it('reads times and stacks cards that would lie over each other', () => {
  expect(['1:23', '83', ' 0:05.5 ', '1:75', 'x', ''].map(readClock)).toEqual([83, 83, 5.5, null, null, null]);
  expect(stack([0, 40, 90, 130, 200], 88)).toEqual([0, 1, 0, 1, 0]);
});

describe('the file', () => {
  it('starts with a few levels and nothing in them', () => {
    const f = cleanFile(null);
    expect(f.levels.map((l) => l.name)).toEqual(['M5S', 'M6S', 'M7S', 'M8S', '絕伊甸']);
    expect(f.timelines).toEqual([]);
    expect(cleanFile({ levels: [] }).levels).toEqual([]);
  });
  it('comes back the same, and says what was looked at last', () => {
    const t = timeline([[0, 'reprisal', 10], [2, 'temperance', 12]], [hit(15), hit(20, 'tank', [190_000, ...Array(7).fill(null)])]);
    const f = { ...cleanFile(null), timelines: [t], last: 't' };
    expect(cleanFile(JSON.parse(JSON.stringify(f)))).toEqual(f);
    expect(lastOf(f)).toBe('M5S，測試');
  });
  it('keeps whom a skill was given to, and reads files that do not say', () => {
    const { uses, ...t } = timeline([[2, 'benison', 1], [2, 'benison', 40], [2, 'benison', 80], [0, 'reprisal', 10]]);
    const f = cleanFile({ timelines: [{ ...t, uses: [{ ...uses[0]!, to: 1 }, uses[1], { ...uses[2]!, to: 8 }, { ...uses[3]!, to: 1 }] }] });
    expect(f.timelines[0]!.uses).toEqual([{ ...uses[0]!, to: 1 }, uses[1], uses[2], uses[3]]);
  });
  it('drops what makes no sense and keeps the rest', () => {
    const t = { ...timeline([[0, 'reprisal', 10], [0, 'veil', 10], [9, 'reprisal', 10]], [hit(1)]), team: [{ job: 'warrior', hp: -5 }, { job: 'nobody' }] };
    const f = cleanFile({ levels: [{ id: 'a', name: 'M8S', kind: '?' }, { id: 'a', name: '又一個' }, 3], timelines: [{ ...t, level: 'a' }, { ...t, level: 'a' }, { ...t, id: 'x', level: 'gone' }, null], last: 'gone', zoom: 900 });
    expect(f.levels).toEqual([{ id: 'a', name: 'M8S', kind: 'other', bosses: [] }]);
    expect(f.timelines.length).toBe(1);
    expect(f.timelines[0]!.uses.map((u) => u.skill)).toEqual(['reprisal']);
    expect(f.timelines[0]!.team).toEqual([{ job: 'warrior', hp: 0 }, ...emptyTeam().slice(1)]);
    expect([f.last, f.zoom]).toEqual([null, 24]);
  });
  it('finds the level of a boss, and remembers where the user put it', () => {
    expect(levelFor('Howling Blade', true, [])).toBe('M8S');
    expect(levelFor('Howling Blade', false, [])).toBe('Howling Blade');
    expect(levelFor('Futures Rewritten (Ultimate)', false, [])).toBe('絕伊甸');
    expect(levelFor('Zoraal Ja', false, [{ id: 'a', name: '極佐拉加', kind: 'extreme', bosses: ['Zoraal Ja'] }])).toBe('極佐拉加');
    expect(['極佐拉加', '絕伊甸', 'P12S', '其他的'].map(kindOf)).toEqual(['extreme', 'ultimate', 'savage', 'other']);
  });
});

describe('FFLogs', () => {
  it('reads the address of a report', () => {
    expect(readAddress('https://www.fflogs.com/reports/aBcD1234eFgH5678#fight=12&type=damage-done')).toEqual({ code: 'aBcD1234eFgH5678', fight: 12 });
    expect(readAddress(' https://tw.fflogs.com/reports/aBcD1234eFgH5678?fight=last ')).toEqual({ code: 'aBcD1234eFgH5678', fight: 'last' });
    expect(readAddress('fflogs.com/reports/a:aBcD1234eFgH5678/')).toEqual({ code: 'a:aBcD1234eFgH5678', fight: null });
    for (const bad of ['', 'https://www.fflogs.com/character/1', 'https://evil.com/reports/aBcD1234eFgH5678', 'https://fflogs.com.evil.com/reports/aBcD1234eFgH5678', 'https://evilfflogs.com/reports/aBcD1234eFgH5678']) expect(readAddress(bad), bad).toBeNull();
  });
  it('lists only fights against a boss', () => {
    expect(readFights({ startTime: 1000, fights: [
      { id: 1, name: 'Trash', encounterID: 0, startTime: 0, endTime: 5 },
      { id: 2, name: 'Howling Blade', encounterID: 100, difficulty: 101, kill: false, bossPercentage: 24.1, startTime: 10_000, endTime: 346_000 },
    ] })).toEqual([{ id: 2, boss: 'Howling Blade', savage: true, kill: false, left: 24.1, length: 336, at: 11_000 }]);
  });

  const report = {
    fights: [{ id: 2, startTime: 10_000, endTime: 70_000, friendlyPlayers: [1, 2, 3] }],
    masterData: {
      actors: [{ id: 3, name: 'C', type: 'Player', subType: 'Scholar' }, { id: 1, name: 'A', type: 'Player', subType: 'Warrior' }, { id: 2, name: 'B', type: 'Player', subType: 'WhiteMage' }, { id: 4, name: 'Eos', type: 'Pet', subType: 'Pet', petOwner: 3 }, { id: 9, name: 'Elsewhere', type: 'Player', subType: 'Monk' }, { id: 50, name: 'Boss', type: 'NPC', subType: 'Boss' }],
      abilities: [{ gameID: 101, name: 'Reprisal' }, { gameID: 102, name: 'Temperance' }, { gameID: 103, name: 'Fey Illumination' }, { gameID: 104, name: 'Heavy Swing' }, { gameID: 201, name: 'Big Hit' }, { gameID: 202, name: 'Buster' }, { gameID: 7, name: 'Attack' }],
    },
  };
  const cast = (timestamp: number, sourceID: number, abilityGameID: number, type = 'cast') => ({ timestamp, type, sourceID, abilityGameID });
  const hurt = (timestamp: number, targetID: number, abilityGameID: number, amount: number, more = {}) => ({ timestamp, type: 'damage', sourceID: 50, targetID, abilityGameID, amount, targetResources: { hitPoints: 1, maxHitPoints: targetID === 1 ? 300_000 : 200_000 }, ...more });

  it('reads who was there and what they used, and a pet for its owner only once', () => {
    const p = readFight(report, 2, [cast(15_000, 1, 101), cast(14_000, 1, 101, 'begincast'), cast(16_000, 2, 102), cast(17_000, 3, 103), cast(17_600, 4, 103), cast(50_000, 4, 103), cast(18_000, 1, 104), cast(18_000, 9, 101)], []);
    expect(p.length).toBe(60);
    expect(p.people.map((x) => [x.name, x.job])).toEqual([['A', 'warrior'], ['B', 'whitemage'], ['C', 'scholar']]);
    expect(p.people.map((x) => x.uses)).toEqual([[{ skill: 'reprisal', t: 5 }], [{ skill: 'temperance', t: 6 }], [{ skill: 'illumination', t: 7 }, { skill: 'illumination', t: 40 }]]);
  });
  it('reads whom a skill for one person was given to', () => {
    const more = { ...report, masterData: { ...report.masterData, abilities: [...report.masterData.abilities, { gameID: 105, name: 'Divine Benison' }] } };
    const at = (timestamp: number, ability: number, targetID?: number) => ({ ...cast(timestamp, 2, ability), targetID });
    const p = readFight(more, 2, [at(15_000, 105, 1), at(35_000, 105, 2), at(55_000, 105, 50), at(60_000, 105), at(16_000, 102, 2)], []);
    expect(p.people[1]!.uses.map((u) => u.to)).toEqual([0, undefined, 1, undefined, undefined]);
  });
  it('makes one card of everyone an attack hits, at the moment the damage is worked out', () => {
    const p = readFight(report, 2, [], [
      hurt(20_000, 1, 201, 999, { type: 'calculateddamage', packetID: 5 }), hurt(20_600, 1, 201, 60_000, { packetID: 5 }), hurt(20_700, 2, 201, 90_000), hurt(20_700, 3, 201, 90_000, { overkill: 10_000 }),
      hurt(30_000, 1, 202, 200_000), hurt(31_000, 1, 7, 5_000), hurt(32_000, 1, 201, 100, { tick: true }), hurt(33_000, 2, 201, 40_000), hurt(34_000, 2, 201, 9, { sourceID: 1 }),
    ]);
    expect(p.hits).toEqual([
      { t: 10, name: 'Big Hit', kind: 'aoe', damage: 83_333, taken: [60_000, 90_000, 100_000] },
      { t: 20, name: 'Buster', kind: 'tank', damage: 200_000, taken: [200_000, null, null] },
      { t: 23, name: 'Big Hit', kind: 'aoe', damage: 40_000, taken: [null, 40_000, null] },
    ]);
    expect(p.people.map((x) => x.hp)).toEqual([300_000, 200_000, 200_000]);
  });
  it('makes do with nothing', () => {
    expect(readFight(null, 1, [null], ['x'])).toEqual({ length: 1, people: [], hits: [] });
  });
  it('puts people on their places', () => {
    expect(seats(JOB)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(seats(['monk', 'whitemage', 'warrior'])).toEqual([2, null, 1, null, 0, null, null, null]);
    expect(seats(['warrior', 'paladin', 'gunbreaker'])).toEqual([0, 1, null, null, null, null, null, null].map((x, i) => (i === 2 ? 2 : x)));
  });
});

describe('names of attacks', () => {
  it('are those of the Traditional Chinese server', () => {
    expect(attackName('Great Divide')).toBe('一刀兩斷');
    // its game files leave this one blank, so it comes from somewhere else
    expect(attackName('Windfang')).toBe('風之魔技');
  });
  it('stay as they are when they are not known, or already changed by the user', () => {
    expect(attackName('Made Up Attack')).toBe('Made Up Attack');
    expect(attackName('死刑')).toBe('死刑');
    expect(attackName('constructor')).toBe('constructor');
  });
});
