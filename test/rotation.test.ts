import { describe, expect, it } from 'vitest';
import { calculate, clock, pushLater } from '../src/shared/rotation/engine';
import { cleanFile, fitPlan, isSkillId, matchPicture, skillsOf } from '../src/shared/rotation/file';
import { groupsOf, withLead } from '../src/shared/rotation/groups';
import { JOBS, ROLES } from '../src/shared/rotation/jobs';
import type { Step } from '../src/shared/rotation/types';

const drg = JOBS['dragoon']!;
const whm = JOBS['whitemage']!;
const plan = (s: string): Step[] => s.split(',').map((x) => { const [g, ...o] = x.trim().split(' '); return { g: g!, o }; });
const heal = (s: string, gcd = 2.5) => calculate(plan(s), gcd, whm.skills, whm);
const many = (id: string, n: number) => Array(n).fill(id).join(',');

describe('example plans', () => {
  it('has no conflict for the dragoon at 2.50 s and ten at 2.45 s', () => {
    expect(calculate(drg.sample.steps, 2.5, drg.skills).problems).toEqual([]);
    expect(calculate(drg.sample.steps, 2.45, drg.skills).problems.length).toBe(10);
  });
  it('has nothing to say about the white mage example', () => {
    const r = calculate(whm.sample.steps, whm.sample.gcd, whm.skills, whm);
    expect(r.problems).toEqual([]);
    expect(r.rows.length).toBe(63);
    expect(r.total).toBeCloseTo(150.5, 1);
  });
  it('has nothing to say about any example, and none is short', () => {
    for (const job of Object.values(JOBS)) {
      const r = calculate(job.sample.steps, job.sample.gcd, job.skills, job);
      expect(r.problems, job.name).toEqual([]);
      expect(r.total, job.name).toBeGreaterThanOrEqual(149.9);
      const [a, b] = job.sample.loop;
      expect(r.rows[b]!.end - r.rows[a]!.t, job.name).toBeGreaterThan(20);
      expect(r.rows[b]!.end - r.rows[a]!.t, job.name).toBeLessThan(63);
    }
  });
  it('keeps the damage over time up and never presses it early in the healer examples', () => {
    for (const [name, dot] of [['whitemage', 'dia'], ['scholar', 'biolysis'], ['astrologian', 'combust3'], ['sage', 'edosis3']] as const) {
      const job = JOBS[name]!;
      const r = calculate(job.sample.steps, job.sample.gcd, job.skills, job);
      const at = r.uses[dot]!.map((u) => u.t);
      expect(at[0], name).toBeLessThan(5);
      for (let i = 1; i < at.length; i++) { expect(at[i]! - at[i - 1]!, name).toBeGreaterThanOrEqual(29); expect(at[i]! - at[i - 1]!, name).toBeLessThan(33); }
    }
  });
  it('finds every picture under all of its names', () => {
    for (const job of Object.values(JOBS)) for (const [id, s] of Object.entries(job.skills)) for (const n of [s.name, s.en, s.cn]) if (n) expect(matchPicture(`${n}.png`, job.skills), `${job.name} ${n}`).toBe(id);
  });
  it('refers only to skills that exist', () => {
    for (const job of Object.values(JOBS)) {
      for (const s of Object.values(job.skills)) for (const id of [...(s.after ?? []), ...(s.notAfter ?? []), ...(s.bars ?? []), ...(s.waives ?? []), s.needs?.id, s.needs?.until, s.bank?.id, s.turns, s.pool, ...Object.keys(s.quickens ?? {})]) if (id) expect(job.skills[id], id).toBeDefined();
      for (const s of Object.values(job.skills)) {
        const eaten = Object.entries(s.eats ?? {}).flatMap(([g, x]) => [g, ...Object.keys(x)]);
        const named = [...Object.keys({ ...s.cost, ...s.gain, ...s.want, ...s.casted, ...s.skipGain, ...s.paidGain, ...s.hasteBy }), ...eaten, ...(s.without ?? []), ...(s.fast ?? []), ...(s.skip ?? []), ...(s.clears ?? []), ...(s.spares ?? []), ...(s.paidBy ? [s.paidBy] : [])];
        for (const g of named) expect(job.gauges?.[g], `${job.name} ${s.name} ${g}`).toBeDefined();
      }
      for (const g of Object.values(job.gauges ?? {})) for (const x of Object.keys(g.then ?? {})) expect(job.gauges?.[x], x).toBeDefined();
      for (const o of job.only ?? []) for (const id of o.allow) expect(job.skills[id], id).toBeDefined();
      for (const x of job.prepull ?? []) expect(job.skills[x.id], x.id).toBeDefined();
      for (const s of job.sample.steps) for (const id of [s.g, ...s.o]) expect(job.skills[id], id).toBeDefined();
      expect(new Set(Object.values(job.skills).map((s) => s.mark)).size).toBe(Object.keys(job.skills).length);
      expect(ROLES.some((r) => r.jobs.some((j) => j.id === job.id && j.name === job.name))).toBe(true);
    }
  });
});

describe('casting and abilities', () => {
  it('takes one ability after a 1.5 s cast and two after an instant spell', () => {
    expect(heal('glare3 assize, glare3').problems).toEqual([]);
    expect(heal('glare3 assize tetra, glare3').problems.map((p) => p.kind)).toEqual(['clip']);
    expect(heal('dia assize tetra, glare3').problems).toEqual([]);
    expect(heal('dia assize tetra benison, glare3').problems.map((p) => p.kind)).toEqual(['clip']);
  });
  it('makes only the next cast instant with swiftcast, and keeps it for that through instant spells', () => {
    const r = heal('dia swiftcast, dia, glare3, glare3');
    expect(r.rows.map((x) => x.cast)).toEqual([0, 0, 0, 1.5]);
    expect(heal('dia swiftcast, raise assize tetra, glare3').rows[1]!.end).toBeCloseTo(5, 5);
    expect(heal('raise, glare3').rows[1]!.t).toBeCloseTo(8.1, 5);
  });
  it('shortens casts and GCDs by 20 % for the 15 seconds of presence of mind', () => {
    const r = heal(`dia presence, ${many('glare3', 9)}`);
    expect(r.rows.map((x) => x.recast)).toEqual([2.5, 2, 2, 2, 2, 2, 2, 2, 2.5, 2.5]);
    expect(r.rows[1]!.cast).toBeCloseTo(1.2, 5);
    expect(heal('dia presence, glare3', 2.41).rows[1]!.recast).toBeCloseTo(1.92, 5);
  });
  it('does not complain about a few hundredths', () => {
    // at 2.44 s, one ability after a hastened cast is 0.03 s short
    expect(heal('dia presence, glare3 assize, glare3', 2.44).problems).toEqual([]);
  });
  it('counts charges', () => {
    expect(heal('dia tetra tetra, dia tetra').problems).toMatchObject([{ kind: 'recast', i: 1, id: 'tetra' }]);
    expect(heal('dia tetra tetra, dia tetra').problems[0]!.wait).toBeCloseTo(60 - 2.5, 5);
  });
  it('allows glare IV three times within 30 s of presence of mind', () => {
    expect(heal('dia presence, glare4, glare4, glare4').problems).toEqual([]);
    expect(heal('dia presence, glare4, glare4, glare4, glare4').problems).toMatchObject([{ kind: 'needs', i: 4 }]);
    expect(heal('glare4').problems).toMatchObject([{ kind: 'needs', i: 0 }]);
    expect(heal('dia temperance caress, dia caress').problems).toMatchObject([{ kind: 'needs', i: 1, j: 0 }]);
  });
});

describe('lilies', () => {
  it('says when there is none yet and how long it takes', () => {
    const r = heal(`dia, ${many('dia', 3)}, solace`);
    expect(r.problems).toMatchObject([{ kind: 'gauge', i: 4, id: 'solace' }]);
    expect(r.problems[0]!.wait).toBeCloseTo(10, 5);
    expect(r.rows[4]!.gauges['blood']).toBe(0);
    expect(heal(`${many('dia', 8)}, solace`).problems).toEqual([]);
  });
  it('says when three lie unused', () => {
    const r = heal(many('dia', 30));
    expect(r.problems).toMatchObject([{ kind: 'gauge', hint: true, i: 25 }]);
    expect(heal(many('dia', 25)).problems).toEqual([]);
  });
  it('opens the blood lily after three and warns before a fourth', () => {
    expect(heal(`${many('dia', 24)}, solace, rapture, solace, misery`).problems).toEqual([]);
    expect(heal(`${many('dia', 24)}, solace, rapture, misery`).problems).toMatchObject([{ kind: 'gauge', id: 'misery', i: 26 }]);
    expect(heal(`${many('dia', 24)}, solace, rapture, solace, ${many('dia', 8)}, solace`).problems).toMatchObject([{ hint: true, id: 'solace', i: 35 }]);
  });
});

const at = (job: string) => (s: string, gcd = 2.5) => calculate(plan(s), gcd, JOBS[job]!.skills, JOBS[job]!);

describe('scholar', () => {
  const sch = at('scholar');
  it('pays from three stacks and says how many are missing', () => {
    const r = sch('ruin2 aetherflow drain, ruin2 drain lustrate, ruin2 indom');
    expect(r.problems).toMatchObject([{ kind: 'gauge', i: 2, j: 0, id: 'indom', by: 'aetherflow', text: '@indom 還差 1 層超流，要先用 @aetherflow 或 @dissipation' }]);
    expect(r.rows.map((x) => x.gauges)).toEqual([{ flow: 2, fairy: 10 }, { flow: 0, fairy: 30 }, { flow: 0, fairy: 30 }]);
  });
  it('warns before stacks are thrown away', () => {
    expect(sch('ruin2 aetherflow drain, ruin2 dissipation').problems).toMatchObject([{ kind: 'gauge', hint: true, id: 'dissipation', text: '超流還有 2 層，先用掉再用 @dissipation，不然會浪費 2 層' }]);
  });
  it('takes nothing for the first skill after recitation', () => {
    expect(sch('ruin2 recitation excog, ruin2 indom').problems).toMatchObject([{ kind: 'gauge', i: 1, id: 'indom' }]);
    expect(sch('ruin2 recitation, adlo, ruin2 excog').problems).toMatchObject([{ kind: 'gauge', id: 'excog' }]);
  });
  it('has no fairy during dissipation, and other shields during seraphism', () => {
    expect(sch('ruin2 dissipation whisper').problems).toMatchObject([{ kind: 'needs', by: 'dissipation', id: 'whisper' }]);
    expect(sch(`ruin2 dissipation, ${many('ruin2', 12)}, ruin2 whisper`).problems).toEqual([]);
    expect(sch('ruin2 seraphism, manifestation, accession, manifestation').problems).toEqual([]);
    expect(sch('ruin2 seraphism, adlo').problems).toMatchObject([{ kind: 'needs', by: 'seraphism', i: 1 }]);
    expect(sch('manifestation').problems).toMatchObject([{ kind: 'needs', by: 'seraphism' }]);
  });
  it('allows two of consolation for each seraph', () => {
    expect(sch('ruin2 seraph consolation, ruin2 consolation').problems).toEqual([]);
    expect(sch('ruin2 consolation').problems).toMatchObject([{ by: 'seraph' }]);
    expect(sch('ruin2 whisper pact').problems).toMatchObject([{ kind: 'gauge', id: 'pact' }]);
  });
});

describe('astrologian', () => {
  const ast = at('astrologian');
  it('starts with the astral cards in hand and the umbral draw ready', () => {
    expect(ast('combust3 balance lord, combust3 umbral spear').problems).toEqual([]);
    expect(ast('combust3 astral').problems).toMatchObject([{ kind: 'needs', by: 'umbral', id: 'astral' }]);
    expect(ast('combust3 spear').problems).toMatchObject([{ kind: 'needs', by: 'umbral' }]);
  });
  it('loses cards with the next draw, uses each once, and shares the 55 seconds', () => {
    expect(ast('combust3 umbral balance').problems[0]!.text).toBe('@balance 在 @umbral 之後就沒了，要等下一次 @astral');
    expect(ast('combust3 balance balance').problems.map((p) => p.kind)).toEqual(['recast']);
    expect(ast('combust3 balance, combust3 balance').problems.map((p) => p.kind)).toEqual(['needs']);
    const r = ast('combust3 umbral, combust3 astral');
    expect(r.problems).toMatchObject([{ kind: 'recast', id: 'astral' }]);
    expect(r.problems[0]!.wait).toBeCloseTo(52.5, 5);
    expect(ast(`combust3 umbral, ${many('combust3', 21)}, combust3 astral balance`).problems).toEqual([]);
  });
  it('takes 2.5 s off every cast for the 15 seconds of lightspeed', () => {
    const r = ast(`malefic lightspeed, ${many('malefic', 7)}, ascend`);
    // pressed at 1.6 s, so the GCD at 15 s is the last one
    expect(r.rows.map((x) => x.cast)).toEqual([1.5, 0, 0, 0, 0, 0, 0, 1.5, 8]);
    expect(ast('combust3 lightspeed, ascend').rows[1]!.cast).toBeCloseTo(5.5, 5);
    expect(ast('combust3 lightspeed swiftcast, malefic, ascend').rows[2]!.cast).toBe(0);
  });
  it('keeps the cooldown of macrocosmos beside a normal GCD', () => {
    const r = ast('macrocosmos microcosmos, malefic, macrocosmos');
    expect(r.rows[0]!.recast).toBe(2.5);
    expect(r.problems).toMatchObject([{ kind: 'recast', id: 'macrocosmos', i: 2 }]);
    expect(r.problems[0]!.wait).toBeCloseTo(175, 5);
  });
});

describe('sage', () => {
  const sge = at('sage');
  const hard = (s: string) => sge(s).problems.filter((p) => !p.hint);
  it('turns the next spell with eukrasia, in 2.5 s for both', () => {
    const r = sge('eukrasia, edosis3, dosis3');
    expect(r.problems).toEqual([]);
    expect(r.rows.map((x) => x.t)).toEqual([0, 1, 2.5]);
    expect(sge('edosis3').problems).toMatchObject([{ kind: 'combo' }]);
    expect(sge('eukrasia, dosis3').problems).toMatchObject([{ kind: 'combo', id: 'dosis3' }]);
    expect(hard('eukrasia, phlegma3, edosis3')).toEqual([]);
    expect(sge('eukrasia, edosis3, ediagnosis').problems).toMatchObject([{ kind: 'combo' }]);
  });
  it('counts the two charges of phlegma', () => {
    const r = { problems: hard('phlegma3, phlegma3, phlegma3') };
    expect(r.problems).toMatchObject([{ kind: 'recast', i: 2, id: 'phlegma3' }]);
    expect(r.problems[0]!.wait).toBeCloseTo(35, 5);
    expect(sge(`phlegma3, phlegma3, ${many('dyskrasia2', 14)}, phlegma3`).problems.filter((p) => p.kind === 'recast')).toEqual([]);
  });
  it('starts with three and gets one every 20 seconds, once there is room', () => {
    expect(sge('dyskrasia2 kerachole ixochole, dyskrasia2 taurochole druochole').problems).toMatchObject([{ kind: 'gauge', id: 'druochole' }]);
    expect(sge('dyskrasia2 kerachole ixochole, dyskrasia2 taurochole druochole').problems[0]!.wait).toBeCloseTo(20.7 - 3.9, 5);
    expect(sge('dyskrasia2 rhizomata').problems).toMatchObject([{ hint: true, id: 'rhizomata' }]);
    expect(sge(many('dyskrasia2', 4)).problems).toMatchObject([{ kind: 'gauge', hint: true }]);
  });
  it('pushes healing abilities back until there is something to pay with', () => {
    const job = JOBS['sage']!;
    const fixed = pushLater(plan(`dyskrasia2 kerachole ixochole, dyskrasia2 taurochole druochole, ${many('dyskrasia2', 12)}`), 2.5, job.skills, job);
    expect(calculate(fixed, 2.5, job.skills, job).problems.filter((p) => !p.hint)).toEqual([]);
    expect(fixed.findIndex((x) => x.o.includes('druochole'))).toBe(8);
  });
});

describe('statuses', () => {
  const kinds = (r: { problems: { hint?: boolean; kind: string }[] }) => r.problems.filter((p) => !p.hint).map((p) => p.kind);
  it('gives them with the combo only, and takes them once', () => {
    const pld = at('paladin');
    expect(pld('fast, riot, royal, atone, supp, sep, holy').problems).toEqual([]);
    expect(pld('fast, riot, royal, atone, supp, sep, holy').rows[6]!.cast).toBe(0);
    expect(kinds(pld('fast, riot, royal, atone, atone'))).toEqual(['needs']);
    expect(kinds(pld('royal, atone'))).toEqual(['combo', 'needs']);
    expect(pld('atone').problems[0]).toMatchObject({ by: 'royal', text: '@atone 現在沒有「贖罪劍預備」，要先用 @royal' });
    expect(pld('fast, holy').rows[1]!.cast).toBe(1.5);
  });
  it('lets a status pay, counts what it paid, and takes seconds off a cooldown', () => {
    const war = at('warrior');
    expect(war('heavy release, fell, fell, fell wrath').problems).toEqual([]);
    expect(kinds(war('heavy release, fell, fell wrath'))).toEqual(['needs']);
    expect(kinds(war('heavy, fell'))).toEqual(['gauge']);
    expect(kinds(war('heavy infuriate, fell'))).toEqual(['needs']);
    const wait = (s: string) => war(s).problems.find((p) => p.kind === 'recast')!.wait!;
    expect(wait('heavy infuriate, inner infuriate, inner infuriate')).toBeCloseTo(60 - 5 - 5 - 5, 5);
  });
  it('ends follow-ups with the next GCD, and those of a fight with their time', () => {
    const gnb = at('gunbreaker');
    expect(gnb('keen bloodfest, gnashing rip, savage tear, wicked gouge').problems).toEqual([]);
    expect(kinds(gnb('keen bloodfest, gnashing, savage rip'))).toEqual(['needs']);
    expect(kinds(gnb(`keen bloodfest, ${many('lightning', 12)}, reign`))).toEqual(['needs']);
  });
  it('makes the three of 血亂 come in turn, with 10 暗血 each', () => {
    const drk = at('darkknight');
    const r = drk('hard delirium, scarlet, comeuppance, torcleaver, hard');
    expect(r.problems).toEqual([]);
    expect(r.rows.at(-1)!.gauges).toEqual({ blood: 30 });
    expect(kinds(drk('hard delirium, scarlet, scarlet'))).toEqual(['needs']);
    expect(kinds(drk('hard bringer'))).toEqual(['needs']);
  });
  it('opens the 必殺技 of a monk by the kinds of 脈輪', () => {
    const mnk = at('monk');
    expect(mnk('boot pb, leap, boot, leap, elixir, boot').problems).toEqual([]);
    expect(mnk('boot pb, leap, boot, leap, phoenix').problems.at(-1)!.text).toBe('@phoenix 要 3 種不同的脈輪');
    expect(mnk('boot pb, leap, twin, demolish, phoenix').problems).toEqual([]);
    expect(kinds(mnk('leap, boot, demolish'))).toEqual(['combo']);
    expect(mnk('rising, demolish').problems).toEqual([]);
    expect(mnk(`boot pb, leap, boot, leap, elixir, boot pb, leap, twin, demolish, phoenix, ${many('boot, twin, demolish', 6)}, boot pb, leap, boot, leap, phantom`, 2).problems).toEqual([]);
  });
  it('has every 印 of a ninja as a GCD of its own, and only the first takes a charge', () => {
    const nin = at('ninja');
    const r = nin('mten, mchi, raiton, spinning', 2.12);
    expect(r.rows.map((x) => Number(x.t.toFixed(2)))).toEqual([0, 0.5, 1, 2.5]);
    expect(nin(`mjin, mchi, raiton, raijuF, ${many('dagger', 5)}, mchi, mten, mjin, suiton kunai`, 2.12).problems).toEqual([]);
    expect(kinds(nin('spinning, mten, mchi, raiton, raijuM, mten, mchi, raiton', 2.12))).toEqual(['recast']);
    expect(nin('spinning kassatsu, mten, mjin, hyosho, mten, mchi, raiton', 2.12).problems).toEqual([]);
    expect(kinds(nin(`${many('dagger', 7)}, dagger kunai`, 2.12))).toEqual(['needs']);
  });
  it('needs no charge after 活殺自在, whichever 忍術 follows', () => {
    const nin = at('ninja');
    const none = 'dagger, mten, mchi, raiton, raijuM, mten, mchi, mjin, suiton';
    const hard = (text: string) => nin(text, 2.12).problems.filter((x) => !x.hint && x.i > 5);
    for (const j of ['mten, mjin, hyosho', 'mchi, mten, goka', 'mten, mchi, raiton', 'mten, mchi, mjin, suiton', 'mjin, fuma', 'mten, mjin, mchi, doton']) expect(hard(`${none} kassatsu, ${j}`)).toEqual([]);
    // also some GCDs later, and it leaves the charges alone
    expect(hard(`${none} kassatsu, dagger, dagger, mten, mjin, hyosho`)).toEqual([]);
    const free = nin('dagger kassatsu, mten, mjin, hyosho, mten, mchi, raiton, mten, mchi, raiton', 2.12).problems;
    expect(kinds({ problems: free } as never)).toEqual(['recast']);
    // only one 忍術, and the way out is named while there is one
    expect(hard(`${none}, mten, mchi, raiton`)).toMatchObject([{ by: 'kassatsu', id: 'mten' }]);
    expect(hard(`${none} kassatsu, mten, mjin, hyosho, mten, mchi, raiton`).map((x) => [x.id, x.by])).toEqual([['mten', undefined]]);
    // one that comes a little early is one mistake
    expect(hard(`${none} kassatsu, mten, mjin, hyosho, dagger kassatsu, mten, mjin, hyosho`).map((x) => x.id)).toEqual(['kassatsu']);
  });
  it('does not count the 水遁 before the pull twice when the plan begins with it', () => {
    const nin = at('ninja');
    const rest = 'spinning, gust dokumori, aeolian, spinning bunshin, kama kunai, mten, mjin, hyosho tcj, mten, mchi, mjin, mten, mchi, raiton, raijuM, raijuM, dagger, mten, mchi, raiton';
    const r = nin(`mten, mchi, mjin, suiton kassatsu, ${rest}`, 2.12);
    expect(r.problems).toEqual([]);
    // the last 雷遁 is pressed about 30 s in
    expect(r.rows.at(-1)!.t).toBeCloseTo(29.5, 0);
    expect(nin('mjin, mchi, mten, huton, dagger kunai, mten, mchi, raiton', 2.12).problems).toEqual([]);
    // two charges are still only two
    expect(kinds(nin('mten, mchi, mjin, suiton, dagger, mten, mchi, raiton, raijuM, mten, mchi, raiton', 2.12))).toEqual(['recast']);
    // and without it the one before the pull counts as before
    expect(kinds(nin('spinning, mten, mchi, raiton, raijuM, mten, mchi, raiton', 2.12))).toEqual(['recast']);
    expect(nin('spinning kunai', 2.12).problems).toEqual([]);
  });
  it('minds the order of the 印, and that nothing comes between them', () => {
    const nin = at('ninja');
    expect(nin('raiton', 2.12).problems.map((x) => x.text)).toEqual(['@raiton 要先結 @mten @mchi']);
    expect(nin('mchi, mten, raiton', 2.12).problems.map((x) => x.text)).toEqual(['@raiton 要先結 @mten @mchi，現在結的是地、天']);
    expect(kinds(nin('mten, mten', 2.12))).toEqual(['needs']);
    expect(kinds(nin('mten, spinning, gust', 2.12))).toEqual(['needs']);
    expect(kinds(nin('spinning kassatsu, mten, mjin, hyoton', 2.12))).toEqual(['needs']);
  });
  it('turns the 印 into 忍術 at once in 天地人', () => {
    const nin = at('ninja');
    const r = nin('spinning tcj, mten, mchi, mjin tenri, raijuM kunai', 2.12);
    expect(r.problems).toEqual([]);
    expect(r.rows.map((x) => x.as)).toEqual([undefined, 'fuma', 'raiton', 'suiton', undefined]);
    expect(r.rows.slice(1, 4).map((x) => x.recast)).toEqual([1, 1, 1.5]);
    expect(nin('spinning tcj, mjin, mchi, mten', 2.12).rows.map((x) => x.as)).toEqual([undefined, 'fuma', 'raiton', 'huton']);
    expect(kinds(nin('spinning tcj, mten, gust', 2.12))).toEqual(['needs']);
  });
  it('says what 月影雷獸爪 needs, and that a combo throws it away', () => {
    const nin = at('ninja');
    expect(nin('spinning, raijuF', 2.12).problems).toMatchObject([{ by: 'raiton', text: '@raijuF 還差 1 層月影雷獸預備，要先用 @raiton' }]);
    expect(nin('mten, mchi, raiton, spinning, raijuF', 2.12).problems.map((x) => [x.hint, x.text])).toEqual([[true, '還有 1 層月影雷獸預備，用了 @spinning 就沒了'], [undefined, '@raijuF 還差 1 層月影雷獸預備，要先用 @raiton']]);
    expect(nin('mten, mchi, raiton, dagger, raijuF', 2.12).problems).toEqual([]);
  });
  it('puts in the 印 that are missing, and keeps them with their 忍術', () => {
    const { skills } = JOBS['ninja']!;
    const lead = (head: string, id: string) => withLead(head ? plan(head) : [], id, skills);
    expect(lead('spinning', 'suiton')).toEqual(['mten', 'mchi', 'mjin', 'suiton']);
    expect(lead('mchi', 'suiton')).toEqual(['mten', 'mjin', 'suiton']);
    expect(lead('mten, mchi', 'raiton')).toEqual(['raiton']);
    expect(lead('mjin', 'raiton')).toEqual(['mchi', 'raiton']);
    expect(lead('mchi', 'raiton')).toEqual(['raiton']);
    expect(lead('mjin', 'fuma')).toEqual(['fuma']);
    expect(lead('spinning tcj, mten, mchi, mjin', 'raiton')).toEqual(['mten', 'mchi', 'raiton']);
    expect(lead('mten, mchi, raiton', 'spinning')).toEqual(['spinning']);
    expect(groupsOf(plan('gust tcj, mten, mchi, mjin, mten, mchi, raiton, gust, mten'), skills)).toEqual([[0, 0], [1, 3], [4, 6], [7, 7], [8, 8]]);
  });
  it('can store a picture for every skill', () => {
    for (const job of Object.values(JOBS)) {
      const ids = Object.keys(job.skills);
      for (const id of ids) expect(isSkillId(id), `${job.name} ${id}`).toBe(true);
      // file names on Windows do not tell capitals apart
      expect(new Set(ids.map((x) => x.toLowerCase())).size).toBe(ids.length);
    }
    const { skills } = JOBS['ninja']!;
    expect(['Forked_Raiju.png', 'Fleeting_Raiju.png', 'Ten.png', '地之印.png', 'Jin.png', 'Ten_Chi_Jin.png'].map((f) => matchPicture(f, skills))).toEqual(['raijuF', 'raijuM', 'mten', 'mchi', 'mjin', 'tcj']);
  });
  it('writes the plans of an older version in the 印 of today, once', () => {
    const f = cleanFile({ plans: [{ id: 'a', job: 'ninja', name: 'x', gcd: 2.12, loop: [1, 3], hits: [], steps: [{ g: 'spinning', o: ['tcj'] }, { g: 'ten', o: ['tenri'] }, { g: 'gust', o: [] }, { g: 'raiton', o: ['dream'] }] }] });
    const p = f.plans.find((x) => x.id === 'a')!;
    expect(p.steps.map((x) => [x.g, ...x.o].join(' '))).toEqual(['spinning tcj', 'mten', 'mchi', 'mjin tenri', 'gust', 'mten', 'mchi', 'raiton dream']);
    expect(p.loop).toEqual([1, 7]);
    expect(cleanFile(JSON.parse(JSON.stringify(f)))).toEqual(f);
  });
  it('knows the 閃 of a samurai and speeds up with 風花', () => {
    const sam = at('samurai');
    const r = sam('gyofu, shifu, kasha, gyofu');
    expect(r.rows.map((x) => x.recast)).toEqual([2.5, 2.5, 2.17, 2.17]);
    expect(sam('gekko, kasha, yukikaze, tmidare, tkset').problems).toEqual([]);
    expect(sam('gekko, tmidare').problems[0]!.text).toBe('@tmidare 要剛好 3 道閃，現在有 1 道');
    expect(sam('gekko, higanbana').problems).toEqual([]);
  });
  it('keeps a reaper to its own skills in 夜遊魂衣, and loses 妖異之鐮 with another skill', () => {
    const rpr = at('reaper');
    expect(rpr('sod circle, soulslice, soulslice stalk, gibbet, harvest enshroud, void, cross lslice, void, cross, communio, perfectio').problems).toEqual([]);
    expect(kinds(rpr('sod circle, soulslice, slice, waxing, harvest enshroud, slice'))).toEqual(['needs']);
    expect(kinds(rpr('soulslice stalk, slice, gibbet'))).toEqual(['needs']);
    expect(kinds(rpr('sod circle, harvest'))).toEqual(['needs']);
  });
  it('gives a viper GCDs of their own lengths', () => {
    const r = at('viper')('steel ire, reawaken, gen1 leg1, gen2, gen3, gen4, ouroboros');
    expect(r.problems).toEqual([]);
    expect(r.rows.map((x) => x.recast)).toEqual([2.5, 2.2, 2, 2, 2, 2, 3]);
    const s = at('viper')('winder, swiftcoil twinfang twinblood, huntcoil');
    expect(s.problems).toEqual([]);
    expect(s.rows.map((x) => x.recast)).toEqual([3, 3, 2.55]);
  });
});

describe('ranged jobs and casters', () => {
  const kinds = (r: { problems: { hint?: boolean; kind: string }[] }) => r.problems.filter((p) => !p.hint).map((p) => p.kind);
  it('ends one song with the next', () => {
    const brd = at('bard');
    expect(brd('burst minuet pitch').problems).toEqual([]);
    expect(kinds(brd('burst minuet ballad, burst pitch'))).toEqual(['needs']);
    expect(kinds(brd('burst finale'))).toEqual(['needs']);
  });
  it('lets a machinist overheat for five', () => {
    const mch = at('machinist');
    expect(mch(`split stabilizer hyper, ${many('blazing', 5)}, metal`).problems).toEqual([]);
    expect(kinds(mch(`split stabilizer hyper, ${many('blazing', 6)}`))).toEqual(['gauge']);
    expect(mch('split double checkmate, split double checkmate, split stabilizer hyper, blazing double, blazing checkmate').problems).toEqual([]);
  });
  it('lets a dancer do nothing but the dance', () => {
    const dnc = at('dancer');
    expect(dnc('standard, step, step, stdfinish, last').problems).toEqual([]);
    expect(kinds(dnc('standard, step, stdfinish'))).toEqual(['needs']);
    expect(kinds(dnc('standard, cascade'))).toEqual(['needs']);
    expect(dnc('stdfinish, last, standard').problems[0]!.wait).toBeCloseTo(15 - 4, 5);
    expect(kinds(dnc('cascade, stdfinish'))).toEqual(['needs']);
  });
  it('counts the MP of a black mage', () => {
    const blm = at('blackmage');
    const mp = (s: string) => blm(s).rows.map((x) => x.gauges['mp']);
    expect(mp('fire3, fire4, fire4, fire4, fire4, despair, blizzard3, blizzard4, paradox, fire3, fire4, fire4, fire4, fire4')).toEqual([8000, 6400, 4800, 3200, 1600, 0, 0, 10000, 10000, 10000, 9200, 8400, 7600, 6000]);
    expect(blm('fire3, fire4, fire4, fire4, fire4, fire4, fire4').problems.at(-1)!.text).toBe('@fire4 MP 不夠，要 1600');
    const r = blm('fire3, despair, blizzard3, blizzard4, fire3');
    expect(r.rows.map((x) => x.cast)).toEqual([3.5, 0, 1.75, 2, 1.75]);
    expect(kinds(blm('fire3, blizzard4'))).toEqual(['gauge']);
    expect(kinds(blm('fire3, flarestar'))).toEqual(['gauge']);
  });
  it('asks 800 MP for 崩潰 in fire and in ice alike', () => {
    const blm = at('blackmage');
    const empty = blm('fire3, despair, blizzard3, scathe');
    expect(empty.problems.map((x) => x.text)).toEqual(['@scathe MP 不夠，要 800']);
    expect(empty.rows.at(-1)!.gauges['mp']).toBe(0);
    const fire = blm('fire3, fire4, fire4, fire4, scathe, scathe');
    expect(fire.problems).toEqual([]);
    expect(fire.rows.at(-1)!.gauges['mp']).toBe(1600);
    expect(blm('fire3, blizzard3, blizzard4, scathe').rows.at(-1)!.gauges['mp']).toBe(9200);
  });
  it('calls the great summons in their order', () => {
    const smn = at('summoner');
    expect(smn('ruin3, solar enksolar, uimpulse').problems).toEqual([]);
    expect(smn('ruin3, bahamut').problems[0]!.text).toBe('@bahamut 還沒輪到，現在輪到烈日龍神');
    expect(kinds(smn('ruin3, solar, titan'))).toEqual(['needs']);
    expect(smn('ruin3, solar').rows.map((x) => x.recast)).toEqual([2.5, 2.5]);
  });
  it('makes every second spell of a red mage instant', () => {
    const rdm = at('redmage');
    expect(rdm('jolt, verthunder, jolt, veraero, verthunder').rows.map((x) => x.cast)).toEqual([2, 0, 2, 0, 5]);
    expect(rdm('jolt, verthunder acceleration, veraero, jolt').rows.map((x) => x.cast)).toEqual([2, 0, 0, 2]);
    expect(rdm('jolt, verthunder manafication, riposte, zwerchhau, redoublement, verflare, scorch, resolution prefulgence').problems).toEqual([]);
    expect(kinds(rdm('jolt, riposte'))).toEqual(['gauge', 'gauge']);
    expect(kinds(rdm('jolt, verthunder manafication, riposte, jolt, zwerchhau'))).toEqual(['combo']);
  });
  it('paints and spends for a pictomancer', () => {
    const pct = at('pictomancer');
    expect(pct('red pommuse, wingmotif wingmuse, green moogle').problems).toEqual([]);
    expect(pct('red pommuse, clawmotif').problems[0]!.text).toBe('@clawmotif 還沒輪到，現在輪到翅膀');
    const r = pct('red starry, green subtractive, blue');
    expect(r.rows[1]!.recast).toBe(1.87);
    expect(kinds(r)).toEqual(['needs']);
    expect(kinds(pct('red, green, blue subtractive'))).toEqual(['gauge']);
    expect(pct('rainbow').rows[0]!).toMatchObject({ cast: 4, recast: 6 });
  });
});

describe('helpers', () => {
  it('pushes abilities back until everything is ready', () => {
    const fixed = pushLater(drg.sample.steps, 2.45, drg.skills);
    expect(calculate(fixed, 2.45, drg.skills).problems.filter((p) => p.kind !== 'combo')).toEqual([]);
    const count = (s: Step[]) => s.reduce((n, x) => n + x.o.length, 0);
    expect(count(fixed)).toBeGreaterThan(count(drg.sample.steps) - 4);
  });
  // a shared Mac takes 6 seconds for it once and 16 the next time, which says nothing; every version is timed on Linux
  it.skipIf(process.env['UNEVEN'])('is quick enough for a whole fight', () => {
    const long = Array.from({ length: 8 }, () => drg.sample.steps).flat();
    const from = performance.now();
    pushLater(long, 2.45, drg.skills);
    expect(performance.now() - from).toBeLessThan(12_000);
    // it has to be allowed to take as long as it may
  }, 20_000);
  it('writes times', () => { expect([clock(0), clock(75.5), clock(75.456, 2), clock(9.9, 1)]).toEqual(['0:00', '1:15', '1:15.46', '0:09.9']); });
  it('finds the skill of a picture by its name in three languages', () => {
    expect(['天輝.png', '天辉.jpg', 'dia.webp', 'Glare_IV.png', 'Icon_Presence of Mind.png', '貓.png'].map((f) => matchPicture(f, whm.skills))).toEqual(['dia', 'dia', 'dia', 'glare4', 'presence', null]);
  });
});

describe('saved file', () => {
  it('starts with an example for every job', () => {
    const f = cleanFile(null);
    expect(f.job).toBe('whitemage');
    expect(f.plans.map((p) => p.name)).toEqual(Object.keys(JOBS).map(() => '木人兩分半'));
    expect(ROLES.flatMap((r) => r.jobs).filter((j) => !JOBS[j.id]).map((j) => j.name)).toEqual(['青魔道士']);
    expect(cleanFile(JSON.parse(JSON.stringify(f)))).toEqual(f);
  });
  it('drops what it does not know and keeps the rest', () => {
    const f = cleanFile({
      job: 'x', plans: [{ id: 'a', job: 'whitemage', name: '一', gcd: 99, steps: [{ g: 'dia', o: ['assize', 'nope'] }, { g: 'gone', o: [] }, 3], loop: [9, -1], hits: [{ t: 5 }, { t: 'x' }] }, { id: 'a', job: 'whitemage' }],
      edits: { whitemage: { changed: { assize: { recast: 45, lock: 'x' }, nope: { recast: 1 } }, own: { 'own-1': { name: '爆發藥', recast: 270, kind: 'ability' }, bad: { name: 'x' } } } },
    });
    expect(f.plans[0]).toEqual({ id: 'a', job: 'whitemage', name: '一', gcd: 3.5, steps: [{ g: 'dia', o: ['assize'] }], loop: [0, 0], hits: [{ t: 5, d: 4, kind: 'aoe', name: '' }] });
    expect(f.plans.length).toBe(Object.keys(JOBS).length);
    const s = skillsOf(whm, f.edits['whitemage']);
    expect(s['assize']!.recast).toBe(45);
    expect(s['own-1']).toMatchObject({ name: '爆發藥', mark: '爆', recast: 270 });
    expect(Object.keys(f.edits['whitemage']!.own)).toEqual(['own-1']);
  });
  it('takes skills that are gone out of an older state of a plan', () => {
    const p = { ...whm.sample, id: 'a', job: 'whitemage', steps: plan('dia own-1, own-2, glare3 assize'), loop: [1, 2] as [number, number] };
    expect(fitPlan(p, whm.skills)).toEqual({ ...p, steps: plan('dia, glare3 assize'), loop: [1, 1] });
    expect(fitPlan({ ...p, steps: plan('own-2') }, whm.skills).steps).toEqual(plan('glare3'));
  });
});
