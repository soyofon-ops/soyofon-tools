import { useState, type KeyboardEvent, type RefObject } from 'react';
import { mentionAt, search, toggled, without, type Mention } from '../../shared/mention';
import type { Bot } from '../../shared/secretary';

type Field = HTMLTextAreaElement;

/** Choosing helpers with @ while writing. `bots` are those that can work now. */
export function useMention(bots: Bot[], text: string, setText: (t: string) => void, field: RefObject<Field | null>) {
  const [ids, setIds] = useState<string[]>([]);
  const [at, setAt] = useState<Mention | null>(null);
  /** Something was ticked: the @ is gone from the text, and the list stays for more. */
  const [more, setMore] = useState(false);
  const [active, setActive] = useState(0);
  const open = !!at || more;
  const hits = search(bots, at?.query ?? '');
  const now = Math.min(active, Math.max(0, hits.length - 1));
  // one that was put to rest or removed in the meantime is no longer chosen
  const chosen = bots.filter((b) => ids.includes(b.id));

  const close = () => { setAt(null); setMore(false); setActive(0); };
  const look = (f: Field) => { setAt(mentionAt(f.value, f.selectionStart)); setMore(false); setActive(0); };
  /** Takes the @ out of the text and leaves the caret where it was. */
  const strip = () => {
    if (!at) return;
    setText(without(text, at));
    const { from } = at;
    requestAnimationFrame(() => field.current?.setSelectionRange(from, from));
  };
  const flip = (id: string) => setIds(toggled(chosen.map((b) => b.id), id));
  const tick = (id: string) => { strip(); flip(id); setActive(Math.max(0, bots.findIndex((b) => b.id === id))); setAt(null); setMore(true); field.current?.focus(); };

  return {
    open, hits, active: now, more, chosen, query: at?.query ?? '', tick, flip, close, point: setActive,
    has: (id: string) => chosen.some((b) => b.id === id),
    clear: () => { setIds([]); close(); },
    field: {
      // what an input method is still putting together is not a name yet
      onChange: (e: { currentTarget: Field; nativeEvent: Event }) => { setText(e.currentTarget.value); if (!(e.nativeEvent as InputEvent).isComposing) look(e.currentTarget); },
      onCompositionEnd: (e: { currentTarget: Field }) => look(e.currentTarget),
      onBlur: close,
    },
    /** True when the key was for the list. Keys of an input method must not come here. */
    key: (e: KeyboardEvent<Field>): boolean => {
      const f = e.currentTarget;
      const used = () => { e.preventDefault(); return true; };
      if (open && e.key === 'Escape') { close(); return used(); }
      if (open && hits.length) {
        const b = hits[now]!;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { setActive((now + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length); return used(); }
        if (e.key === ' ') { tick(b.id); return used(); }
        if ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey)) {
          if (!more) { strip(); if (!ids.includes(b.id)) flip(b.id); }
          close();
          return used();
        }
      }
      if (e.key === 'Backspace' && f.selectionStart === 0 && f.selectionEnd === 0 && chosen.length) { flip(chosen.at(-1)!.id); return used(); }
      return false;
    },
  };
}
export type Mentions = ReturnType<typeof useMention>;
