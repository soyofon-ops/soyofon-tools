import type { ReactNode } from 'react';
import type { Theme } from '../../shared/types';

export const THEMES: { id: Theme; name: string }[] = [{ id: 'light', name: '光帶' }, { id: 'wing', name: '翅脈' }, { id: 'sword', name: '晶劍' }];

export function Switch({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} className="switch" onClick={() => onChange(!on)}><i /></button>;
}

export function Row({ label, note, on, onChange, icon, disabled }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void; icon?: ReactNode; disabled?: boolean }) {
  return (
    <div className="row">
      {icon}
      <div className="grow">{label}{note && <small>{note}</small>}</div>
      <Switch label={label} on={on} onChange={onChange} disabled={disabled} />
    </div>
  );
}

export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; name: string; /** How many there are, beside the name. */ count?: number | null }[]; onChange: (v: T) => void }) {
  return <div className="seg" role="group" aria-label={label}>{options.map((o) => <button key={o.id} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.name}{o.count != null && <span className="count">{o.count}</span>}</button>)}</div>;
}
