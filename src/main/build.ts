import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

/** The version that runs, which after an update is not the one the program file has. */
export const version = (JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as { version: string }).version;
/** Finds the packages with compiled parts, which only the program itself carries. */
export const native = createRequire(globalThis.deskShell?.base ?? import.meta.url);
