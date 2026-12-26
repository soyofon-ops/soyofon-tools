import { useEffect, useState } from 'react';
import type { Ask } from '../../shared/secretary';

/** Goes through her questions one by one and hands all the answers over at the end. */
export function useAsk(ask: Ask | null) {
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const id = ask?.id;
  useEffect(() => { setAt(0); setAnswers([]); setPicked([]); }, [id]);
  const q = ask?.questions[at];
  const answer = (text: string) => {
    if (!ask || !text.trim()) return;
    const all = [...answers.slice(0, at), text.trim()];
    setAnswers(all);
    setPicked([]);
    if (all.length < ask.questions.length) setAt(all.length); else window.api.desk.do({ type: 'answer', id: ask.id, answers: all });
  };
  return {
    q, at, count: ask?.questions.length ?? 0, picked, answers,
    choose: (i: number) => { if (q?.multi) setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i].sort((a, b) => a - b))); else if (q) answer(q.options[i]!.label); },
    send: () => { if (q) answer(picked.map((i) => q.options[i]!.label).join(', ')); },
    answer,
    back: () => { setPicked([]); setAt(Math.max(0, at - 1)); },
  };
}
