import { useEffect, useRef, useState } from 'react';
import { SIZE } from '../../shared/gcd';
import type { AppState } from '../../shared/types';
import type { Shown } from '../../preload';

const STATE = { ready: 'GCD 好了', spinning: '轉圈中', searching: '找圖示中，打一下木人' } as const;

/** What the watching window sees at this moment. */
export function Live({ app, counts }: { app: AppState; counts?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => window.api.onReading(setShown), []);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !shown?.picture) return;
    const img = ctx.createImageData(SIZE, SIZE);
    shown.picture.forEach((v, i) => img.data.set([v, v, v, 255], i * 4));
    ctx.putImageData(img, 0, 0);
  }, [shown]);
  const r = shown?.reading;
  if (app.regionProblem) return <p className="error" role="alert">{app.regionProblem}</p>;
  if (!r) return null;
  const hidden = r.visible === false;
  const words = hidden ? '看不到圖示。快捷列移動過的話，請重新框選' : `${STATE[r.state]}${r.state === 'spinning' ? ` ${Math.round(r.progress * 100)}%` : ''}${r.state === 'ready' && r.idle > 0.05 ? `，已經 ${r.idle.toFixed(1)} 秒沒按` : ''}`;
  return (
    <>
      <div className="live">
        <canvas ref={canvas} width={SIZE} height={SIZE} aria-label="程式現在看到的圖示" />
        <div>
          <b data-state={hidden ? 'hidden' : r.state}>{words}</b>
          <p>上一個 GCD：{r.lastGcd ? `${r.lastGcd.toFixed(2)} 秒` : '還沒有'}　每秒看 {r.fps} 張</p>
          {counts && <p>打了 {r.count} 個 GCD，慢按 {r.slow.length} 次{r.slow.length ? `：${r.slow.slice(-6).map((x) => `${x.late.toFixed(2)} 秒`).join('、')}` : ''}</p>}
        </div>
      </div>
      {r.error && <p className="error" role="alert">{r.error}</p>}
    </>
  );
}
