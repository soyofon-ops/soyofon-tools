// Hidden page: looks at one icon on the screen, picture by picture. Nothing but that icon is read or kept.
import { SIZE, toGray, type GcdEvent } from '../../shared/gcd';
import { regionInFrame } from '../../shared/geometry';
import type { Beat } from '../../shared/monitor';
import { IconWatcher } from '../../shared/watcher';
import type { WatchConfig } from '../../preload';
import type { WatchReading } from '../../shared/types';

interface TrackProcessor { readable: ReadableStream<VideoFrame> }
declare const MediaStreamTrackProcessor: new (o: { track: MediaStreamTrack; maxBufferSize?: number }) => TrackProcessor;

const RECORD = 16 + SIZE * SIZE;
/** Seconds after the end of a cooldown before a press counts as late. */
const SLOW = 0.15;
let watcher = new IconWatcher();
let known = false;
let gray: Uint8Array | null = null;
let reading: WatchReading = { state: 'searching', progress: 0, idle: 0, fps: 0, lastGcd: null, count: 0, slow: [] };
let idleSince: number | null = null;
let told: Beat | null = null;
let recording: { parts: Uint8Array[]; events: GcdEvent[] } | null = null;
let arrivals: number[] = [];

function send(): void {
  const now = performance.now() / 1000;
  arrivals = arrivals.filter((a) => a > now - 1);
  window.api.watch.reading({ reading: { ...reading, idle: idleSince !== null ? now - idleSince : 0, fps: arrivals.length }, picture: gray });
}

function flush(): void {
  if (!recording?.parts.length) return;
  const all = new Uint8Array(recording.parts.length * RECORD);
  recording.parts.forEach((p, i) => all.set(p, i * RECORD));
  recording.parts = [];
  window.api.watch.chunk(all);
}

/** Tells the main process what changed. Nothing is sent while all stays as it was. */
function tell(b: Beat): void {
  const was = told;
  const moved = b.endsIn === null || !was || was.endsIn === null ? b.endsIn !== (was?.endsIn ?? null) : Math.abs(b.endsIn - was.endsIn) > 0.02;
  if (was && !b.pressed && !moved && b.state === was.state && b.visible === was.visible && b.clear === was.clear && (b.idle === null) === (was.idle === null)) return;
  told = b;
  window.api.watch.beat(b);
}

async function run({ region, sourceId }: WatchConfig): Promise<void> {
  watcher = new IconWatcher(region.middle ?? null);
  known = !!region.middle;
  const video = { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId, maxFrameRate: 60, maxWidth: 7680, maxHeight: 4320 } };
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: video as unknown as MediaTrackConstraints });
  const track = stream.getVideoTracks()[0]!;
  const canvas = new OffscreenCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'medium';
  const frames = new MediaStreamTrackProcessor({ track, maxBufferSize: 2 }).readable.getReader();
  for (;;) {
    const { value: frame, done } = await frames.read();
    if (done || !frame) break;
    const arrived = performance.now() / 1000;
    const t = frame.timestamp / 1e6;
    const r = regionInFrame(region, { width: frame.displayWidth, height: frame.displayHeight });
    ctx.drawImage(frame, r.x, r.y, r.width, r.height, 0, 0, SIZE, SIZE);
    frame.close();
    gray = toGray(ctx.getImageData(0, 0, SIZE, SIZE).data);
    arrivals.push(arrived);
    const now = watcher.push(gray, t);
    // the pictures have their own clock; this turns their times into how long ago that was
    const ago = (x: number) => performance.now() / 1000 - (arrived + x - t);
    const start = now.events.findLast((e) => e.type === 'start');
    if (start) {
      reading.count++;
      if (now.late > SLOW) reading.slow = [...reading.slow, { at: Date.now(), late: now.late }].slice(-50);
    }
    idleSince = now.idleFrom === null ? null : arrived + now.idleFrom - t;
    reading = { ...reading, state: now.state, progress: now.progress, lastGcd: watcher.lastGcd, visible: now.visible };
    tell({
      state: now.state, visible: now.visible, clear: now.clear, idle: now.idleFrom === null ? null : ago(now.idleFrom), endsIn: now.endsAt === null ? null : -ago(now.endsAt), lastGcd: watcher.lastGcd,
      ...(start ? { pressed: { ago: ago(start.at), late: now.late } } : {}),
    });
    if (watcher.middle && !known && watcher.lastGcd !== null) { known = true; window.api.watch.middle(watcher.middle); }
    if (recording) {
      const part = new Uint8Array(RECORD);
      new DataView(part.buffer).setFloat64(0, t, true);
      new DataView(part.buffer).setFloat64(8, arrived, true);
      part.set(gray, 16);
      recording.parts.push(part);
      recording.events.push(...now.events);
      if (recording.parts.length >= 60) flush();
    }
    if (now.events.length) send();
  }
  reading = { ...reading, error: '螢幕畫面中斷了，請關掉再打開監看。' };
  send();
}

window.api.watch.onConfig((c) => {
  run(c).catch((e: unknown) => { reading = { ...reading, error: `讀不到螢幕畫面：${e instanceof Error ? e.message : String(e)}` }; send(); });
});
window.api.watch.onRecordStart(() => { recording = { parts: [], events: [] }; });
window.api.watch.onRecordStop(() => { if (!recording) return; flush(); window.api.watch.finish({ events: recording.events }); recording = null; });
setInterval(send, 100);
