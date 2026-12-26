import { createWriteStream, mkdirSync, writeFileSync, type WriteStream } from 'node:fs';
import { join } from 'node:path';
import { createGzip, type Gzip } from 'node:zlib';
import type { GcdEvent } from '../shared/gcd';
import type { Region } from '../shared/types';

/**
 * Keeps what the watcher saw, only the framed icon, so its judgement can be checked and tuned later.
 * frames.bin.gz: per picture, 8 bytes picture time (s), 8 bytes arrival time (s), then SIZE x SIZE gray bytes.
 */
export class Recorder {
  private gz: Gzip | null = null;
  private out: WriteStream | null = null;
  dir = '';

  start(root: string, info: { region: Region; version: string }): void {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    this.dir = join(root, `錄製-${stamp}`);
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(join(this.dir, 'info.json'), JSON.stringify(info, null, 2));
    this.gz = createGzip({ level: 4 });
    this.out = createWriteStream(join(this.dir, 'frames.bin.gz'));
    this.gz.pipe(this.out);
  }

  add(chunk: Uint8Array): void { this.gz?.write(chunk); }

  finish(r: { events: GcdEvent[] }): void {
    if (!this.gz) return;
    writeFileSync(join(this.dir, 'events.json'), JSON.stringify(r, null, 1));
    this.gz.end();
    this.gz = null;
    this.out = null;
  }
}
