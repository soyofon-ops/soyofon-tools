// Makes dist/DesktopTools-update.zip from out/: `npm run dist:update -- <private key>`
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';
import { NOTES } from '../src/shared/notes.ts';
import { isUpdateFile, MANIFEST, SHELL, SIGNATURE } from '../src/shared/update.ts';

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const { version, type, name, productName } = read('package.json');
const electron = Number(read('node_modules/electron/package.json').version.split('.')[0]);
const files = { 'package.json': Buffer.from(JSON.stringify({ name, productName, version, type, main: 'out/main/index.js', needs: { shell: SHELL, electron } })) };
for (const dir of ['out', 'resources']) for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) if (f.isFile()) { const p = `${f.parentPath}/${f.name}`.replaceAll('\\', '/'); files[p] = readFileSync(p); }
const odd = Object.keys(files).filter((p) => !isUpdateFile(p));
if (odd.length) throw new Error(`names that an update cannot hold: ${odd.join(', ')}`);
const manifest = Buffer.from(JSON.stringify({ app: 'desktop-tools', version, shell: SHELL, electron, notes: NOTES, files: Object.fromEntries(Object.entries(files).map(([p, d]) => [p, createHash('sha256').update(d).digest('hex')])) }));
const out = { [MANIFEST]: manifest, ...files };
if (process.argv[2]) out[SIGNATURE] = Buffer.from(sign(null, manifest, createPrivateKey(readFileSync(process.argv[2]))).toString('base64'));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/DesktopTools-update.zip', zipSync(out, { level: 6 }));
console.log(`dist/DesktopTools-update.zip ${version}, ${Object.keys(files).length} files${process.argv[2] ? ', signed' : ', not signed'}`);
