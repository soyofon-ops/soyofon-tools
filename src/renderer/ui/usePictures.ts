import { useEffect, useRef, useState } from 'react';
import { fitted, HEAVY, KINDS, KINDS_SAID, MAX_PICTURES, type Sent } from '../../shared/pictures';

export interface Draft extends Sent { id: number; url: string }

const encode = (c: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('not encoded'))), type, quality));

/** Draws the picture anew in the size it is looked at. What else the file knew, such as where a photo was taken, stays behind. */
async function prepare(file: File): Promise<Sent & { url: string }> {
  const bitmap = await createImageBitmap(file);
  try {
    let { width, height } = fitted(bitmap.width, bitmap.height);
    const c = document.createElement('canvas');
    const draw = (paper: boolean) => {
      [c.width, c.height] = [width, height];
      const x = c.getContext('2d')!;
      if (paper) { x.fillStyle = '#fff'; x.fillRect(0, 0, width, height); }
      x.imageSmoothingQuality = 'high';
      x.drawImage(bitmap, 0, 0, width, height);
    };
    let blob: Blob | null = null;
    // letters on a screen stay sharp in a PNG
    if (file.type !== 'image/jpeg') { draw(false); blob = await encode(c, 'image/png'); }
    if (!blob || blob.size > HEAVY) {
      draw(true);
      blob = await encode(c, 'image/jpeg', 0.9);
      for (let q = 0.8; blob.size > HEAVY; q = Math.max(0.5, q - 0.15)) {
        if (q === 0.5) { [width, height] = [Math.max(1, Math.round(width * 0.8)), Math.max(1, Math.round(height * 0.8))]; draw(true); }
        blob = await encode(c, 'image/jpeg', q);
      }
    }
    return { data: new Uint8Array(await blob.arrayBuffer()), width, height, url: URL.createObjectURL(blob) };
  } finally { bitmap.close(); }
}

const filesOf = (d: DataTransfer | null) => [...(d?.files ?? [])];
let last = 0;

/** Pictures to go with the words: chosen, pasted or dropped anywhere in the window while `on`. */
export function usePictures(on: boolean, added: () => void) {
  const [list, setList] = useState<Draft[]>([]);
  const [pending, setPending] = useState(0);
  const [note, setNote] = useState('');
  const [over, setOver] = useState(false);
  // the count that also knows of those still being made ready
  const taken = useRef(0);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 5000); return () => clearTimeout(t); }, [note]);

  const add = async (files: File[]) => {
    if (!files.length) return;
    const good = files.filter((f) => KINDS.includes(f.type));
    const some = good.slice(0, Math.max(0, MAX_PICTURES - taken.current));
    setNote(good.length < files.length ? `只能加 ${KINDS_SAID} 的圖` : some.length < good.length ? `一次最多 ${MAX_PICTURES} 張` : '');
    added();
    taken.current += some.length;
    setPending((n) => n + some.length);
    // one after the other: big photos take a lot of memory while they are open
    for (const f of some) {
      try { const p = await prepare(f); setList((l) => [...l, { ...p, id: ++last }]); }
      catch (e) { console.error(e); taken.current--; setNote('有一張圖打不開，沒有加進來'); }
      setPending((n) => n - 1);
    }
  };
  const now = useRef(add);
  now.current = add;
  useEffect(() => {
    setOver(false);
    const holds = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const drag = (e: DragEvent) => { if (!holds(e)) return; e.preventDefault(); e.dataTransfer!.dropEffect = on ? 'copy' : 'none'; setOver(on); };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const drop = (e: DragEvent) => { setOver(false); if (!holds(e)) return; e.preventDefault(); if (on) void now.current(filesOf(e.dataTransfer)); };
    // text copied from a document can bring a picture of itself along: then the text is meant
    const paste = (e: ClipboardEvent) => { const f = filesOf(e.clipboardData); if (!on || !f.length || e.clipboardData!.getData('text/plain').trim()) return; e.preventDefault(); void now.current(f); };
    window.addEventListener('dragover', drag);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    window.addEventListener('paste', paste);
    return () => { window.removeEventListener('dragover', drag); window.removeEventListener('dragleave', leave); window.removeEventListener('drop', drop); window.removeEventListener('paste', paste); };
  }, [on]);

  return {
    list, pending, note, over, add,
    any: list.length + pending > 0,
    remove: (id: number) => { const p = list.find((x) => x.id === id); if (!p) return; URL.revokeObjectURL(p.url); taken.current--; setList((l) => l.filter((x) => x.id !== id)); setNote(''); },
    /** Hands them over and starts empty. Whoever takes them lets go of their addresses. */
    take: (): Draft[] => { taken.current = 0; setList([]); setNote(''); return list; },
  };
}
export type Pictures = ReturnType<typeof usePictures>;
export const sentOf = (all: Draft[]): Sent[] => all.map(({ data, width, height }) => ({ data, width, height }));
export const letGo = (all: Draft[]) => all.forEach((p) => URL.revokeObjectURL(p.url));
