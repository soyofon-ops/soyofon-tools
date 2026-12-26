// Runs the judgement again on a recording: node --experimental-strip-types scripts/replay.ts <recording folder>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { SIZE, type GcdEvent } from '../src/shared/gcd.ts';
import { IconWatcher } from '../src/shared/watcher.ts';

export interface Frame { t: number; arrived: number; gray: Uint8Array }

export function read(dir: string): Frame[] {
  const data = gunzipSync(readFileSync(join(dir, 'frames.bin.gz')));
  const one = 16 + SIZE * SIZE;
  const first = data.readDoubleLE(0);
  return Array.from({ length: Math.floor(data.length / one) }, (_, i) => {
    const p = i * one;
    return { t: data.readDoubleLE(p) - first, arrived: data.readDoubleLE(p + 8), gray: data.subarray(p + 16, p + one) };
  });
}

export function judge(frames: Frame[], watcher = new IconWatcher()): (GcdEvent & { late: number })[] {
  return frames.flatMap((f) => { const s = watcher.push(f.gray, f.t); return s.events.map((e) => ({ ...e, late: e.type === 'start' ? s.late : 0 })); });
}

if (import.meta.main) {
  const frames = read(process.argv[2]!);
  const watcher = new IconWatcher();
  const events = judge(frames, watcher);
  const gaps = frames.slice(1).map((f, i) => f.t - frames[i]!.t).sort((a, b) => a - b);
  const m = watcher.middle;
  console.log(`畫面 ${frames.length} 張，共 ${frames.at(-1)!.t.toFixed(1)} 秒，間隔中位數 ${(gaps[gaps.length >> 1]! * 1000).toFixed(1)} ms，最長 ${(gaps.at(-1)! * 1000).toFixed(1)} ms`);
  console.log(`圖示中心 ${m ? `${m.x.toFixed(1)}, ${m.y.toFixed(1)}` : '沒找到'}`);
  let start: number | null = null;
  let ready: number | null = null;
  for (const e of events) {
    if (e.type === 'start') { start = e.at; console.log(`${e.at.toFixed(3)}　空了 ${ready === null ? '—' : (e.at - ready).toFixed(3)}，其中能按 ${e.late.toFixed(3)}`); }
    else { ready = e.at; console.log(`　　長度 ${start === null ? '—' : (e.at - start).toFixed(3)}`); }
  }
}
