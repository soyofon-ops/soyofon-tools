import { useRef } from 'react';
import { KINDS, KINDS_SAID, MAX_PICTURES } from '../../shared/pictures';
import { Icon } from './Icon';
import './pictures.css';
import type { Pictures } from './usePictures';

/** The pictures that will go along, inside the field. */
export function Shots({ p }: { p: Pictures }) {
  return (
    <>
      {p.any && (
        <div className="shots" role="group" aria-label="要一起送的圖">
          {p.list.map((x, i) => <div key={x.id} className="shot"><img src={x.url} alt={`第 ${i + 1} 張圖`} draggable={false} /><button type="button" aria-label={`拿掉第 ${i + 1} 張圖`} title="拿掉這張圖" onMouseDown={(e) => e.preventDefault()} onClick={() => p.remove(x.id)}><Icon name="close" size={12} /></button></div>)}
          {Array.from({ length: p.pending }, (_, i) => <div key={`p${i}`} className="shot wait" role="status" aria-label="正在準備圖" />)}
        </div>
      )}
      {p.note && <p className="shotnote" role="status">{p.note}</p>}
    </>
  );
}

/** Opens the system's window to choose files. */
export function PickPictures({ p, size, className, picking }: { p: Pictures; size: number; className?: string; picking?: (on: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} aria-label="加圖片" title="加圖片，也可以直接貼上或拖進來" onClick={() => { picking?.(true); input.current?.click(); }}><Icon name="picture" size={size} /></button>
      <input ref={(e) => { input.current = e; if (e) e.oncancel = () => picking?.(false); }} type="file" hidden multiple accept={KINDS.join(',')} onChange={(e) => { picking?.(false); const f = [...(e.target.files ?? [])]; e.target.value = ''; void p.add(f); }} />
    </>
  );
}

export const DropHere = () => <div className="drop" aria-hidden="true"><Icon name="picture" size={44} />放開就加進來<small>{KINDS_SAID}，一次最多 {MAX_PICTURES} 張</small></div>;
