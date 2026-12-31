import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { JOBS, ROLES } from '../../shared/rotation/jobs';
import type { JobEdits } from '../../shared/rotation/types';
import { MOST_HP } from '../../shared/mitigation/file';
import { ROLE_SKILLS, skillsFor } from '../../shared/mitigation/skills';
import type { Member } from '../../shared/mitigation/types';
import { SkillIcon, Skills } from '../rotation/SkillIcon';
import { Icon } from '../ui/Icon';

export const Shared = createContext<{ pictures: Record<string, Record<string, string>>; edits: Record<string, JobEdits> }>({ pictures: {}, edits: {} });

export const jobName = (id: string | null) => (id && JOBS[id]?.name) || '空著';
export const teamText = (team: Member[]) => team.filter((m) => m.job).map((m) => jobName(m.job)).join('、') || '還沒選職業';
/** Those there is data for. */
export const JOB_LIST = ROLES.map((r) => ({ role: r.role, jobs: r.jobs.filter((j) => JOBS[j.id]) }));

/** The picture a skill has in the planner. */
export function JobIcon({ job, skill }: { job: string; skill: string }) {
  const { pictures, edits } = useContext(Shared);
  const value = useMemo(() => {
    const picture = pictures[job]?.[skill] ?? (ROLE_SKILLS.includes(skill) ? Object.values(pictures).find((p) => p[skill])?.[skill] : undefined);
    return { skills: skillsFor(job, edits), pictures: picture ? { [skill]: picture } : {} };
  }, [job, skill, pictures, edits]);
  return <Skills.Provider value={value}><SkillIcon id={skill} /></Skills.Provider>;
}

export const Back = ({ to, onClick }: { to: string; onClick: () => void }) => <button className="job back" onClick={onClick}><Icon name="left" size={16} /><span>{to}</span></button>;

/** A page to fill in: one column in the middle. */
export function Sheet({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <main className="sheetpage"><div className="column"><header><h1>{title}</h1>{note && <p>{note}</p>}</header>{children}</div></main>;
}

const digits = (s: string) => Number(s.replace(/[^\d]/g, '').slice(0, 7));
/** A whole number with commas. Empty stands for nothing known. */
export function Amount({ label, value, onChange, disabled }: { label: string; value: number | null; onChange: (n: number | null) => void; disabled?: boolean }) {
  const show = (n: number | null) => (n ? n.toLocaleString('en-US') : '');
  const [text, setText] = useState(show(value));
  useEffect(() => { setText((t) => (digits(t) === (value ?? 0) ? t : show(value))); }, [value]);
  return <input className="amount num" aria-label={label} inputMode="numeric" placeholder="沒填" disabled={disabled} value={text}
    onChange={(e) => { setText(e.target.value); const n = Math.min(MOST_HP, digits(e.target.value)); onChange(n || null); }} onBlur={() => setText(show(value))} />;
}
