import { useEffect, useState } from 'react';
import type { RunLine } from '../../shared/schedule';
import type { Desk } from '../../shared/secretary';

export function useDesk(): Desk | null {
  const [desk, setDesk] = useState<Desk | null>(null);
  useEffect(() => { void window.api.desk.load().then(setDesk); return window.api.desk.on(setDesk); }, []);
  return desk;
}

export function useRuns(): RunLine[] {
  const [runs, setRuns] = useState<RunLine[]>([]);
  useEffect(() => { void window.api.desk.loadRuns().then(setRuns); return window.api.desk.onRuns(setRuns); }, []);
  return runs;
}

/** Text that is kept while it is typed and handed on a moment later, so the cursor never jumps. */
export function useDraft(value: string, keep: (v: string) => void): [string, (v: string) => void, () => void] {
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => { if (draft === null) return; const t = setTimeout(() => keep(draft), 350); return () => clearTimeout(t); }, [draft]);
  return [draft ?? value, setDraft, () => { if (draft !== null) { keep(draft); setDraft(null); } }];
}
