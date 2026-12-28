import { execFileSync, execSync } from 'node:child_process';
const { _electron } = await import(process.env.PLAYWRIGHT);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const APP = '/Applications/桌面小工具.app';
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', timeout: 60_000 }).trim(); } catch (e) { return `! ${String(e.stderr || e.message).trim().slice(0, 300)}`; } };
console.log(sh('sw_vers -productVersion; uname -m; sysctl -n machdep.cpu.brand_string'));
async function look(name, args) {
  let app; const err = [];
  try {
    app = await _electron.launch({ executablePath: `${APP}/Contents/MacOS/桌面小工具`, args, timeout: 40_000 });
    app.process().stderr?.on('data', (d) => err.push(String(d)));
    await sleep(6000);
    const w = app.windows().find((x) => x.url().includes('/settings/')) ?? app.windows()[0];
    const gl = await w.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2', { stencil: true, antialias: true }); const e = g?.getExtension('WEBGL_debug_renderer_info'); return g ? [g.getParameter(g.MAX_TEXTURE_SIZE), e && g.getParameter(e.UNMASKED_RENDERER_WEBGL)] : null; });
    const st = await app.evaluate(({ app: a }) => { const s = a.getGPUFeatureStatus(); return { webgl: s.webgl, gpu: s.gpu_compositing, raster: s.rasterization }; });
    console.log(`${gl ? 'OK ' : 'NO '} ${name}`, JSON.stringify(gl), JSON.stringify(st));
  } catch (e) { console.log('ERR', name, String(e).slice(0, 200)); }
  const g = [...new Set(err.join('').split('\n').filter((l) => /gl_|GPU|EGL|dylib|viz_main/i.test(l)).map((l) => l.replace(/^\[[^\]]*\]\s*/, '').slice(0, 160)))]; if (g.length) console.log('     ', g.slice(0, 5).join('\n      '));
  await app?.close().catch(() => {}); await sleep(1500);
}
await look('as it is', []);
if (process.arch === 'arm64') {
  const at = Math.floor(Date.now() / 1000).toString(16);
  for (const [n, flag] of [['quarantined, allowed by the user', '01c3'], ['quarantined, not looked at yet', '0083']]) {
    console.log(sh(`xattr -r -w com.apple.quarantine "${flag};${at};Chrome;" "${APP}"; xattr -p com.apple.quarantine "${APP}/Contents/Frameworks/Electron Framework.framework/Versions/A/Libraries/libEGL.dylib"`));
    await look(n, []);
  }
  console.log(sh('log show --last 3m --style compact --predicate \'process == "syspolicyd" OR subsystem == "com.apple.syspolicy"\' | grep -iE "libEGL|libGLES|桌面小工具|desktop-tools" | tail -15'));
  sh(`xattr -cr "${APP}"`);
}
await look('software drawing allowed', ['--enable-unsafe-swiftshader']);
await look('software drawing forced', ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
await look('blocklist ignored', ['--ignore-gpu-blocklist']);
await look('OpenGL instead of Metal', ['--use-angle=gl']);
await look('no GPU sandbox', ['--disable-gpu-sandbox']);
await look('GPU off, software allowed', ['--disable-gpu', '--enable-unsafe-swiftshader']);
