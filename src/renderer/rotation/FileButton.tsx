import type { ReactNode } from 'react';

export function FileButton({ label, multiple, picture, onFiles, children }: { label: string; multiple?: boolean; picture?: boolean; onFiles: (f: File[]) => void; children?: ReactNode }) {
  return (
    <label className={picture ? 'file picture' : 'file line'} data-tip={picture ? label : '一次選多張圖，檔名用技能名稱，繁體、簡體、英文都可以'}>
      {children ?? label}
      <input type="file" accept="image/*" multiple={multiple} aria-label={label} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f); }} />
    </label>
  );
}
