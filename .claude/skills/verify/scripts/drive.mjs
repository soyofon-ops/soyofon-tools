#!/usr/bin/env node
// Drives the real program for a check: its own screen, its own settings, its own copy of the build. Linux only.
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { fakeFFLogs } from './fake-fflogs.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');
const OUT = join(ROOT, 'artifacts/verify');
const PREFIX = 'desktop-tools-verify-';
const PATIENCE = 5000;
const SAVED = { settings: 'settings.json', rotations: 'rotations.json', mitigations: 'mitigations.json', reminders: 'secretary/reminders.json' };
const USAGE = `drive.mjs [--run <id>] <command>
  launch                               build this checkout and start it with nothing saved
  doctor                               is this run worth driving? changes nothing
  windows                              every window: page, shown, focused, always on top, place
  window <page> shown|hidden|closed    wait until the window is like that
  tree <page>                          roles and names on a page
  see <page> <role> <name> [k=v]       wait for it; k: checked pressed selected disabled value
  gone <page> <role> <name>            wait until it is not there
  text <page> <words>                  wait until these words are on the page
  notext <page> <words>                wait until they are not
  click <page> <role> <name>           a click; the name must match exactly
  fill <page> <role> <name> <value>    empty a field and type into it
  choose <page> <name> <option>        an option of a list that folds out
  press <page> <key>                   a key in that window, such as Escape or Control+z
  x <xdotool words...>                 the real mouse and keyboard of this screen
  shot <page|desktop> <name>           a picture into the evidence folder
  saved settings|rotations|mitigations|reminders  the file the program wrote
  again                                start the program a second time, as a user does
  restart                              quit it and start it again with what it saved
  log                                  what the program printed
  stop                                 quit it and delete its settings; the evidence stays`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const fail = (why) => { throw new Error(why); };
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const newest = (dir) => Math.max(...readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => statSync(join(f.parentPath, f.name)).mtimeMs));
const infoOf = (dir) => { try { return JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')); } catch { return null; } };
const runs = () => readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)).map((n) => infoOf(join(tmpdir(), n))).filter((r) => r && r.root === ROOT);

function theRun(id) {
  const all = runs().filter((r) => !id || r.id === id);
  if (all.length > 1) fail(`several runs: ${all.map((r) => r.id).join(', ')}. Say which with --run <id>`);
  return all[0] ?? fail(id ? `no run ${id}` : 'nothing is running. Start with: launch');
}

// ---- the keeper: stays behind while the program runs, and does what the commands ask

async function keep(dir) {
  const info = infoOf(dir);
  const { _electron } = createRequire(import.meta.url)('playwright');
  // the user's Claude Code and Git sign-in are left out, so every run starts the same and no message is ever sent
  const env = { PATH: '/usr/bin:/bin', HOME: join(dir, 'home'), XDG_CONFIG_HOME: join(dir, 'home/.config'), LANG: 'C.UTF-8', TZ: process.env.TZ ?? 'Asia/Taipei', DISPLAY: info.display };
  const program = createRequire(join(ROOT, 'package.json'))('electron');
  // FFLogs is played by a server of this run: nobody's key is needed, and nothing goes out
  const port = await fakeFFLogs(dir);
  const args = ['--no-sandbox', `--host-resolver-rules=MAP www.fflogs.com:443 127.0.0.1:${port}`, '--ignore-certificate-errors', join(dir, 'app')];
  let app;
  let printed = '';
  const hear = (d) => { printed += d; appendFileSync(join(info.evidence, 'program.log'), d); };
  const start = async () => {
    app = await _electron.launch({ executablePath: program, args, env, timeout: 60_000 });
    app.process().stderr.on('data', hear);
    app.process().stdout.on('data', hear);
    app.on('window', watch);
    app.windows().forEach(watch);
  };
  const watch = (p) => {
    p.on('pageerror', (e) => hear(`page error in ${p.url()}: ${e}\n`));
    p.on('crash', () => hear(`page crashed: ${p.url()}\n`));
    p.on('console', (m) => { if (m.type() === 'error') hear(`console error in ${p.url()}: ${m.text()}\n`); });
  };
  const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ page: w.webContents.getURL().split('/').at(-2), shown: w.isVisible(), focused: w.isFocused(), top: w.isAlwaysOnTop(), ...w.getBounds() })));
  const until = async (what, ok) => { for (const end = Date.now() + PATIENCE; ;) { const r = await ok(); if (r) return r; if (Date.now() > end) fail(`waited ${PATIENCE / 1000} s: ${what}`); await sleep(100); } };
  const page = (name) => until(`no window ${name}`, () => app.windows().find((w) => w.url().includes(`/${name}/index.html`)));
  const named = async (name, role, label) => (await page(name)).getByRole(role, { name: label, exact: true });
  // nothing opens by itself once the clock is not used any more
  const usesClock = () => { try { return JSON.parse(readFileSync(join(dir, 'home/.config/desktop-tools/settings.json'), 'utf8')).tools?.clock !== false; } catch { return true; } };
  const ready = async () => { await app.evaluate(({ app: a }) => a.whenReady().then(() => true)); if (usesClock()) await (await page('clock')).waitForFunction(() => document.querySelector('#root')?.childElementCount); };
  const quit = async () => { const p = app.process(); await app.close(); await until('it did not quit', () => p.exitCode !== null || p.signalCode !== null); };
  const now = {
    checked: (l) => l.getAttribute('aria-checked').then(async (a) => a ?? String(await l.isChecked())),
    pressed: (l) => l.getAttribute('aria-pressed'), selected: (l) => l.getAttribute('aria-selected'),
    disabled: async (l) => String(await l.isDisabled()), value: (l) => l.inputValue(),
  };

  const does = {
    doctor: async () => {
      const at = await app.evaluate(({ app: a }) => ({ version: a.getVersion(), data: a.getPath('userData'), program: a.getAppPath() }));
      const wants = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
      const all = await windows();
      const checks = [
        ['the program is running', alive(app.process().pid), `pid ${app.process().pid}`],
        ['its settings are apart from everybody else\'s', at.data.startsWith(dir), at.data],
        ['it is the copy this run built', at.program.startsWith(dir), at.program],
        ['its version is the one in package.json', at.version === wants, `${at.version}, wants ${wants}`],
        ['nothing in src changed since it was built', newest(join(ROOT, 'src')) <= info.built, `built ${new Date(info.built).toISOString()} from ${info.commit}`],
        ['no page has crashed or thrown', !/^page (error|crashed)/m.test(printed), `open now: ${all.map((w) => w.page).join(' ') || 'none'}`],
      ];
      const said = checks.map(([n, ok, more]) => `${ok ? 'ok ' : 'BAD'} ${n} (${more})`).join('\n');
      return checks.every((c) => c[1]) ? said : fail(`${said}\nnot worth driving: stop, then launch again`);
    },
    windows: async () => (await windows()).map((w) => JSON.stringify(w)).join('\n'),
    window: async (name, how) => {
      if (!['shown', 'hidden', 'closed'].includes(how)) fail(USAGE);
      await until(`${name} is not ${how}`, async () => { const w = (await windows()).find((x) => x.page === name); return how === 'closed' ? !w : w && w.shown === (how === 'shown'); });
      return `${name} is ${how}`;
    },
    tree: async (name) => (await page(name)).locator('body').ariaSnapshot(),
    see: async (name, role, label, more) => {
      const l = await named(name, role, label);
      await l.first().waitFor({ timeout: PATIENCE });
      if (!more) return `there: ${role} ${label}`;
      const [k, v] = [more.slice(0, more.indexOf('=')), more.slice(more.indexOf('=') + 1)];
      if (!now[k]) fail(USAGE);
      let was;
      await until(`${role} ${label} is not ${more}`, async () => (was = await now[k](l)) === v).catch((e) => fail(`${e.message}, but ${was}`));
      return `there: ${role} ${label}, ${more}`;
    },
    gone: async (name, role, label) => { await (await named(name, role, label)).first().waitFor({ state: 'hidden', timeout: PATIENCE }); return `gone: ${role} ${label}`; },
    text: async (name, words) => { await (await page(name)).getByText(words).first().waitFor({ timeout: PATIENCE }); return `reads: ${words}`; },
    notext: async (name, words) => { await (await page(name)).getByText(words).first().waitFor({ state: 'hidden', timeout: PATIENCE }); return `does not read: ${words}`; },
    click: async (name, role, label) => { await (await named(name, role, label)).click({ timeout: PATIENCE }); return `clicked ${role} ${label}`; },
    fill: async (name, role, label, value) => { await (await named(name, role, label)).fill(value, { timeout: PATIENCE }); return `filled ${role} ${label}: ${value}`; },
    choose: async (name, label, option) => { await (await named(name, 'combobox', label)).selectOption({ label: option }, { timeout: PATIENCE }); return `chose ${option} in ${label}`; },
    press: async (name, key) => { await (await page(name)).keyboard.press(key); return `pressed ${key}`; },
    x: async (...words) => execFileSync('xdotool', words, { env, encoding: 'utf8', timeout: 20_000 }).trim() || 'done',
    shot: async (name, label) => {
      if (!label || basename(label) !== label) fail(USAGE);
      const file = join(info.evidence, `${label}.png`);
      if (name === 'desktop') execFileSync('import', ['-window', 'root', file], { env, timeout: 20_000 });
      else await (await page(name)).screenshot({ path: file });
      return file;
    },
    saved: async (which) => { await sleep(600); return readFileSync(join(dir, 'home/.config/desktop-tools', SAVED[which] ?? fail(USAGE)), 'utf8'); },
    again: async () => { execFileSync(program, args, { env, timeout: 20_000, stdio: 'ignore' }); return 'started a second time; it handed over to the first and ended'; },
    restart: async () => { await quit(); await start(); await ready(); return 'started again with what it had saved'; },
    log: async () => printed || 'nothing',
    stop: async () => { await quit(); return 'the program has quit'; },
  };

  const tell = (r) => writeFileSync(join(dir, 'started.json'), JSON.stringify(r));
  try { await start(); await ready(); } catch (e) { await app?.close().catch(() => {}); tell({ ok: false, said: `${e.stack}\n${printed}` }); process.exit(1); }
  let line = Promise.resolve();
  const server = createServer({ allowHalfOpen: true }, (s) => {
    let got = '';
    s.on('data', (d) => { got += d; }).on('error', () => {}).on('end', () => {
      line = line.then(async () => {
        const [name, ...rest] = JSON.parse(got);
        let r;
        try { r = { ok: true, said: await does[name](...rest) }; } catch (e) { r = { ok: false, said: stripVTControlCharacters(e.message).trim() }; }
        const brief = ['tree', 'log', 'saved'].includes(name) && r.ok ? `${r.said.length} characters` : r.said;
        appendFileSync(join(info.evidence, 'steps.log'), `${new Date().toISOString()} ${r.ok ? 'ok ' : 'BAD'} ${[name, ...rest].join(' ')}\n    ${String(brief).replaceAll('\n', '\n    ')}\n`);
        s.end(JSON.stringify(r), () => { if (name === 'stop' && r.ok) process.exit(0); });
      });
    });
  });
  server.listen(join(dir, 'socket'), () => tell({ ok: true }));
}

// ---- the commands

const ask = (run, words) => new Promise((done, no) => {
  let got = '';
  const s = connect(join(run.dir, 'socket')).on('data', (d) => { got += d; }).on('error', no);
  s.on('end', () => { try { done(JSON.parse(got)); } catch { no(new Error('the keeper ended without an answer')); } });
  s.end(JSON.stringify(words));
});

/** Ends only what this run started: its keeper, its program and its screen. */
async function clear(run) {
  for (const group of [run.keeper, run.screen]) if (group) try { process.kill(-group, 'SIGTERM'); } catch { /* it has ended */ }
  for (let i = 0; i < 30 && [run.keeper, run.screen].some((p) => p && alive(p)); i++) await sleep(100);
  rmSync(run.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

async function launch() {
  if (process.platform !== 'linux') fail('Linux only: on Windows and macOS the program always uses the real settings of whoever is signed in, and this would change them');
  if (!existsSync(join(ROOT, 'node_modules/electron'))) fail('first: npm ci --legacy-peer-deps');
  for (const tool of ['Xvfb', 'xdotool', 'import']) try { execFileSync('which', [tool], { stdio: 'ignore' }); } catch { fail(`${tool} is missing. First: apt-get install -y xvfb xdotool imagemagick`); }
  const dir = mkdtempSync(join(tmpdir(), PREFIX));
  const id = basename(dir).slice(PREFIX.length);
  const run = { id, dir, root: ROOT, evidence: join(OUT, id), built: Date.now(), commit: git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--', 'src') ? ' with changes' : '') };
  const note = () => writeFileSync(join(dir, 'run.json'), JSON.stringify(run));
  try {
    mkdirSync(join(dir, 'home/.config'), { recursive: true });
    mkdirSync(run.evidence, { recursive: true });
    // a copy, so that building again does not pull the pages away from under a program that runs
    execFileSync('npx', ['electron-vite', 'build', '--outDir', join(dir, 'app/out')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
    cpSync(join(ROOT, 'package.json'), join(dir, 'app/package.json'));
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'app/node_modules'));
    // its number and the end of the line can come apart, and it dies if nobody is there for the second
    const screen = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1600x1000x24', '-nolisten', 'tcp'], { detached: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
    run.screen = screen.pid;
    run.display = await new Promise((done, no) => { let n = ''; screen.stdio[3].on('data', (d) => { n += d; if (n.endsWith('\n')) done(`:${n.trim()}`); }); screen.once('exit', () => no(new Error('the screen did not start'))); });
    screen.unref();
    screen.stdio[3].destroy();
    note();
    const said = openSync(join(run.evidence, 'keeper.log'), 'a');
    const keeper = spawn(process.execPath, [fileURLToPath(import.meta.url), '--keep', dir], { detached: true, stdio: ['ignore', said, said] });
    keeper.unref();
    run.keeper = keeper.pid;
    note();
    for (const end = Date.now() + 75_000; ; await sleep(100)) {
      const r = existsSync(join(dir, 'started.json')) && JSON.parse(readFileSync(join(dir, 'started.json'), 'utf8') || 'null');
      if (r) { if (!r.ok) fail(r.said); break; }
      if (!alive(keeper.pid) || Date.now() > end) fail(`it did not start, see ${run.evidence}`);
    }
  } catch (e) { await clear(run); throw e; }
  return `ready: run ${id}\nevidence: ${run.evidence}`;
}

const words = process.argv.slice(2);
if (words[0] === '--keep') await keep(words[1]);
else try {
  const id = words[0] === '--run' ? words.splice(0, 2)[1] : null;
  const [name] = words;
  if (!name || !USAGE.includes(`\n  ${name} `)) fail(USAGE);
  if (name === 'launch') console.log(await launch());
  else {
    const run = theRun(id);
    const r = await ask(run, words).catch((e) => ({ ok: false, said: `run ${run.id} does not answer: ${e.message}` }));
    if (name === 'stop') { await clear(run); r.said += `\nevidence: ${run.evidence}`; }
    console.log(r.said);
    if (!r.ok) process.exitCode = 1;
  }
} catch (e) { console.error(e.message); process.exitCode = 1; }
