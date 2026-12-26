import { useEffect, useRef, useState } from 'react';
import type { Desk } from '../../shared/secretary';
import { Stage } from './stage';

/** Keeps the model on the screen the same as the one that was chosen, and says how that went. */
export function useStage(desk: Desk | null, edge?: { top: number; side: number }, onShape?: (id: string, width: number, height: number) => void) {
  const box = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [state, setState] = useState<'empty' | 'loading' | 'ready' | 'failed'>('empty');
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
    s.show(figure, latest.current!).then(() => { if (here) { if (latest.current) s.apply(latest.current); setStage(s); setState('ready'); } }).catch((e: unknown) => { console.error('figure', e); if (here) setState('failed'); });
    return () => { here = false; setStage(null); s.destroy(); };
    // a model is told apart by its id; the object itself is new with every message
  }, [figure?.id, core]);
  useEffect(() => { if (stage && look) stage.apply(look); }, [stage, look]);
  return { box, stage, state };
}
