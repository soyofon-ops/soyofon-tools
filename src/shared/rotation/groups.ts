import type { SkillId, SkillSet, Step } from './types';

/** First and last GCD of what is pressed as one: a single skill, or a 忍術 with its 印. */
export type Group = [number, number];

export function groupsOf(steps: Step[], skills: SkillSet): Group[] {
  const out: Group[] = [];
  const part = (i: number) => !!steps[i] && !!skills[steps[i]!.g]?.part;
  for (let i = 0; i < steps.length;) {
    let to = i;
    const run = i ? steps[i - 1]!.o.map((id) => skills[id]?.run ?? 0).find((n) => n) : 0;
    if (part(i)) {
      if (run) while (to - i + 1 < run && part(to + 1)) to++;
      else {
        let k = i;
        while (part(k)) k++;
        // parts that nothing follows stand alone
        if (steps[k] && skills[steps[k]!.g]?.lead) to = k;
      }
    }
    out.push([i, to]);
    i = to + 1;
  }
  return out;
}

export const groupAt = (groups: Group[], i: number): Group => groups.find(([a, b]) => i >= a && i <= b) ?? [i, i];

/** The parts at the end of these steps that still wait for the skill they belong to. */
function open(steps: Step[], skills: SkillSet): SkillId[] {
  const out: SkillId[] = [];
  for (const [a, b] of groupsOf(steps, skills).reverse()) {
    if (a !== b || !skills[steps[a]!.g]?.part || (a && steps[a - 1]!.o.some((id) => skills[id]?.run))) break;
    out.unshift(steps[a]!.g);
  }
  return out;
}

/** What is put in for a skill after `head`: itself, and before it the parts that are still missing. */
export function withLead(head: Step[], id: SkillId, skills: SkillSet): SkillId[] {
  const lead = skills[id]?.lead?.(open(head, skills));
  return [...(lead ?? []), id];
}
