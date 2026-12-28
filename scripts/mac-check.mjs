// Looks at the installed program from inside: every window, the keyboard and the clipboard.
import { execFileSync } from 'node:child_process';
const { _electron } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = await _electron.launch({ executablePath: '/Applications/DesktopTools.app/Contents/MacOS/DesktopTools', timeout: 60_000 });
app.process().stderr?.on('data', (d) => { if (!/DevTools|ws:\/\//.test(d)) process.stdout.write(`ERR ${d}`); });
const page = (n) => app.windows().find((w) => w.url().includes(`/${n}/index.html`));
const need = async (n) => { for (let i = 0; i < 60; i++) { if (page(n)) return page(n); await sleep(250); } throw new Error(`no window: ${n}`); };
const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ page: w.webContents.getURL().split('/').at(-2), visible: w.isVisible(), focused: w.isFocused(), top: w.isAlwaysOnTop(), all: w.isVisibleOnAllWorkspaces(), ...w.getBounds() })));
const front = () => { try { return execFileSync('osascript', ['-e', 'tell application "System Events" to get name of first process whose frontmost is true'], { encoding: 'utf8', timeout: 15_000 }).trim(); } catch (e) { return `? ${String(e.stderr ?? e).slice(0, 120)}`; } };
const keys = (s) => { try { execFileSync('osascript', ['-e', `tell application "System Events" to ${s}`], { timeout: 15_000 }); return true; } catch (e) { console.log('no keys:', String(e.stderr ?? e).slice(0, 200)); return false; } };
const shot = (f) => { try { execFileSync('screencapture', ['-x', `seen/${f}.png`]); } catch (e) { console.log('no picture', f, String(e).slice(0, 100)); } };
let bad = 0;
const check = (name, ok, more = '') => { console.log(ok ? 'ok ' : 'BAD', name, more); if (!ok) bad++; };

const settings = await need('settings');
const clock = await need('clock');
await sleep(3000);
console.log(await app.evaluate(({ app: a, screen, Menu }) => ({ version: a.getVersion(), packaged: a.isPackaged, arch: process.arch, dock: a.dock?.isVisible(), os: process.getSystemVersion(), work: screen.getPrimaryDisplay().workArea, menu: Menu.getApplicationMenu()?.items.length })));
let all = await windows();
console.log(JSON.stringify(all));
check('clock is shown on top, on every desktop', all.some((w) => w.page === 'clock' && w.visible && w.top && w.all));
check('nothing in the Dock', !(await app.evaluate(({ app: a }) => a.dock?.isVisible())));
await settings.screenshot({ path: 'seen/settings.png' });
await clock.screenshot({ path: 'seen/clock.png', omitBackground: true });
shot('desktop');
for (const p of ['general', 'update', 'secretary', 'plans', 'link']) { await settings.evaluate((x) => window.api.send({ type: 'settings.open', page: x }), p); await sleep(700); await settings.screenshot({ path: `seen/settings-${p}.png` }); }
check('shortcuts are named as on a Mac', (await settings.evaluate(() => window.api.send({ type: 'settings.open', page: 'general' })), await sleep(500), (await settings.locator('main').innerText()).includes('Ctrl+Option+L')));

// typing into the bubble while another program is in front
await settings.evaluate(() => window.api.send({ type: 'secretary.set', patch: { visible: true } }));
await need('figure'); await sleep(2500);
execFileSync('open', ['-a', 'TextEdit']); await sleep(3000);
const before = front();
await page('figure').evaluate(() => window.api.send({ type: 'secretary.speak' }));
await sleep(2500);
all = await windows();
const b = all.find((w) => w.page === 'bubble');
check('the bubble opens and has the keyboard', !!b?.visible && b.focused, JSON.stringify(b));
console.log('in front before and now:', before, '|', front());
shot('bubble');
const field = page('bubble')?.getByRole('textbox');
if (field && keys('keystroke "abc"')) {
  await sleep(500); const typed = await field.inputValue();
  keys('keystroke "a" using command down'); keys('keystroke "c" using command down'); await sleep(400);
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
  keys('key code 124'); keys('keystroke "v" using command down'); await sleep(500);
  check('typing, copying and pasting', typed === 'abc' && copied === 'abc' && (await field.inputValue()) === 'abcabc', JSON.stringify([typed, copied, await field.inputValue()]));
  keys('keystroke "a" using command down'); keys('key code 51'); keys('key code 53'); await sleep(1500);
  all = await windows(); check('Esc closes it', !all.find((w) => w.page === 'bubble')?.visible); console.log('in front afterwards:', front());
}
await settings.evaluate(() => window.api.send({ type: 'rotation.open' })).catch(() => {}); await sleep(2500);
await page('rotation')?.screenshot({ path: 'seen/rotation.png' });
await settings.evaluate(() => window.api.send({ type: 'secretary.talk' })).catch(() => {}); await sleep(2000);
await page('chat')?.screenshot({ path: 'seen/chat.png' });
console.log(JSON.stringify(await windows()));
await app.close();
console.log(bad ? `${bad} bad` : 'all good');
process.exit(bad ? 1 : 0);
