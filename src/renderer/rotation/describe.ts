import type { JobRules, Skill, SkillSet } from '../../shared/rotation/types';

const secs = (n: number) => `${Number(n.toFixed(2))} 秒`;

/** When a skill may be used and what it changes, in words. */
export function condition(s: Skill, skills: SkillSet, job: JobRules): string {
  const n = (id: string) => skills[id]?.name ?? id;
  const out: string[] = [];
  const amounts = (of: Record<string, number>, word: string) => { for (const [id, k] of Object.entries(of)) { const g = job.gauges?.[id]; if (g && !g.hidden) out.push(`${word} ${k} ${g.unit}${g.name}`); } };
  const gauge = (id: string) => job.gauges?.[id];
  /** What a status comes from, or the status itself if no single skill gives it. */
  const from = (id: string) => {
    const by = Object.keys(skills).filter((k) => skills[k] !== s && (skills[k]!.gain?.[id] || skills[k]!.casted?.[id]));
    const name = gauge(id)?.name ?? '';
    return by.length ? `先用${by.slice(0, 3).map(n).join('或')}${by.length > 3 ? '等' : ''}` : name === s.name ? '' : `要有${name}`;
  };
  const needed = { ...s.want, ...s.cost };
  for (const id of Object.keys(needed)) if (gauge(id)?.hidden) { const x = from(id); if (x) out.push(x); }
  if (s.needs) {
    const { id, within, times } = s.needs;
    out.push(`${within === Infinity ? `先用${n(id)}` : `${n(id)}後 ${within} 秒內`}${times && times !== Infinity ? `，${times} 次` : ''}`);
  }
  if (s.after) out.push(`接${s.after.map(n).join('、')}`);
  if (s.notAfter) out.push(`${s.notAfter.map(n).join('、')}之後會變成別招`);
  if (s.bank) out.push(`${n(s.bank.id)} ${s.bank.per} 次後`);
  if (s.turns) out.push(`和${n(s.turns)}輪流，共用冷卻`);
  if (s.pool) out.push(`和${n(s.pool)}共用冷卻`);
  if (s.want) amounts(s.want, '要有');
  if (s.cost) amounts(s.cost, '用');
  if (s.paidBy) out.push(`有${gauge(s.paidBy)?.name}時不用`);
  if (s.gain) amounts(s.gain, '得');
  if (s.drops) out.push(`會讓${s.drops.map((x) => gauge(x)?.name).join('、')}消失`);
  if (s.without) { const w = s.without.map(gauge).filter((g) => g && !g.hidden); if (w.length) out.push(`${w.map((g) => g!.name).join('、')}時不能用`); }
  if (s.fast) out.push(`有${s.fast.map((x) => gauge(x)?.name).join('或')}時瞬發`);
  if (s.quickens) for (const [id, k] of Object.entries(s.quickens)) if (!out.some((x) => x.includes('秒冷卻')) && !s.note) out.push(`${n(id)}少 ${k} 秒冷卻`);
  if (s.haste) out.push(`詠唱和 GCD 縮短 ${s.haste * 100}%`);
  if (s.cut) out.push(`詠唱縮短 ${s.cut} 秒`);
  if (s.instant) out.push('下一個魔法不用詠唱');
  if ((s.charges ?? 1) > 1) out.push(`可累積 ${s.charges} 次`);
  if (s.note) out.push(s.note);
  return out.join('，');
}

export function describe(s: Skill, skills: SkillSet, job: JobRules): string {
  const out = [s.kind === 'gcd' ? (s.cast ? `詠唱 ${secs(s.cast)}` : '瞬發') : `冷卻 ${secs(s.recast ?? 0)}`];
  if (s.kind === 'gcd' && s.recast) out.push(`GCD 固定 ${secs(s.recast)}`);
  if (s.span) out.push(`GCD ${secs(s.span)}`);
  if (s.cool) out.push(`冷卻 ${secs(s.cool)}`);
  if (s.lasts) out.push(`持續 ${secs(s.lasts)}`);
  const c = condition(s, skills, job);
  return `${s.name}\n${out.join('，')}${c ? `\n${c}` : ''}`;
}
