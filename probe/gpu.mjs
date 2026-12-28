import { execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const { _electron } = await import(process.env.PLAYWRIGHT);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', timeout: 90_000 }).trim(); } catch (e) { return `! ${String(e.stderr || e.message).trim().slice(0, 400)}`; } };
const OURS = '/Applications/桌面小工具.app/Contents/MacOS/桌面小工具';
mkdirSync('/tmp/mini', { recursive: true });
writeFileSync('/tmp/mini/package.json', '{"name":"mini","main":"main.js"}');
writeFileSync('/tmp/mini/main.js', `const {app,BrowserWindow}=require('electron');for(const s of (process.env.SW||'').split(' ').filter(Boolean)){const [k,v]=s.split('=');app.commandLine.appendSwitch(k,v)}app.whenReady().then(()=>{const w=new BrowserWindow({show:true});w.loadURL('about:blank')})`);
sh('cp -R /tmp/el/node_modules/electron/dist/Electron.app /tmp/Stock.app');
const STOCK = '/tmp/Stock.app/Contents/MacOS/Electron';
sh('cp -R /tmp/Stock.app /tmp/Resigned.app && codesign --force --deep -s - /tmp/Resigned.app');
sh('ditto /Applications/桌面小工具.app /tmp/Ascii.app');
async function look(name, executablePath, args, env = {}) {
  let app; const err = [];
  try {
    app = await _electron.launch({ executablePath, args, env: { ...process.env, ...env }, timeout: 40_000 });
    app.process().stderr?.on('data', (d) => err.push(String(d)));
    await sleep(5000);
    const w = app.windows()[0];
    const gl = await w.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2', { stencil: true }); const e = g?.getExtension('WEBGL_debug_renderer_info'); return g ? [g.getParameter(g.MAX_TEXTURE_SIZE), e && g.getParameter(e.UNMASKED_RENDERER_WEBGL)] : null; });
    const st = await app.evaluate(({ app: a }) => { const s = a.getGPUFeatureStatus(); return s.webgl; });
    console.log(`${gl ? 'OK ' : 'NO '} ${name}`, JSON.stringify(gl), st);
  } catch (e) { console.log('ERR', name, String(e).slice(0, 200)); }
  const g = [...new Set(err.join('').split('\n').filter((l) => /gl_|GPU|EGL|dylib|viz_main|vulkan|ICD|sandbox|deny/i.test(l)).map((l) => l.replace(/^\[[^\]]*\]\s*/, '').slice(0, 220)))]; if (g.length && (!/^OK/.test('') )) console.log('      ' + g.slice(0, env.VK_LOADER_DEBUG ? 25 : 4).join('\n      '));
  await app?.close().catch(() => {}); await sleep(1200);
}
console.log(sh('sw_vers -productVersion; uname -m; system_profiler SPDisplaysDataType | head -30'));
const SW = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
await look('stock, plain', STOCK, ['/tmp/mini']);
await look('stock, software', STOCK, [...SW, '/tmp/mini']);
await look('stock, software for webgl', STOCK, ['--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '/tmp/mini']);
await look('stock, software, no gpu sandbox', STOCK, [...SW, '--disable-gpu-sandbox', '/tmp/mini']);
await look('stock resigned, software', '/tmp/Resigned.app/Contents/MacOS/Electron', [...SW, '/tmp/mini']);
await look('ours, software for webgl', OURS, ['--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl']);
await look('ours, software, no gpu sandbox', OURS, [...SW, '--disable-gpu-sandbox']);
await look('ours in a plain path, software', '/tmp/Ascii.app/Contents/MacOS/桌面小工具', SW);
await look('ours, software, in process', OURS, [...SW, '--in-process-gpu']);
await look('ours, talking loader', OURS, [...SW, '--disable-gpu-sandbox'], { VK_LOADER_DEBUG: 'all' });
