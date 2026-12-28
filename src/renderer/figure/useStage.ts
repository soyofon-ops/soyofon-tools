import { useEffect, useRef, useState } from 'react';
import type { Desk } from '../../shared/secretary';
import { Stage, Trouble } from './stage';

export interface Failure { kind: 'core' | 'webgl' | 'model'; /** For whoever has to find out more. */ detail: string }
function failure(e: unknown): Failure {
  const words = (x: unknown): string => (x instanceof Error ? `${x.message}${x.cause ? `（${words(x.cause)}）` : ''}` : String(x));
  return { kind: e instanceof Trouble ? e.kind : 'model', detail: words(e).slice(0, 300) };
}

/** Keeps the model on the screen the same as the one that was chosen, and says how that went. */
export function useStage(desk: Desk | null, edge?: { top: number; side: number }, onShape?: (id: string, width: number, height: number) => void) {
  const box = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [state, setState] = useState<'empty' | 'loading' | 'ready' | 'failed'>('empty');
  const [why, setWhy] = useState<Failure | null>(null);
  const [turn, setTurn] = useState(0);
  const figure = desk?.figures.find((f) => f.id === desk.settings.figure);
  const look = desk?.look;
  const core = !!desk?.core;
  const latest = useRef(look);
  latest.current = look;
  useEffect(() => {
    if (!box.current || !figure || !core) { setState('empty'); return; }
    const s = new Stage(box.current, edge);
    s.onShape = onShape ?? null;
    let here = true;
    setState('loading');
    setWhy(null);
    s.show(figure, latest.current!).then(() => { if (here) { if (latest.current) s.apply(latest.current); setStage(s); setState('ready'); } }).catch((e: unknown) => { console.error('figure', e); if (here) { setWhy(failure(e)); setState('failed'); } });
    return () => { here = false; setStage(null); s.destroy(); };
    // a model is told apart by its id; the object itself is new with every message
  }, [figure?.id, core, turn]);
  useEffect(() => { if (stage && look) stage.apply(look); }, [stage, look]);
  return { box, stage, state, why, again: () => setTurn((n) => n + 1) };
}
