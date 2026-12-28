import type { TrackKey } from './types';

/** On a Mac some things have other names. */
export const MAC = typeof process !== 'undefined' && process.platform ? process.platform === 'darwin' : typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac');

const NAMED: Record<string, string> = {
  Space: 'Space', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Delete: 'Delete', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  NumpadAdd: 'numadd', NumpadSubtract: 'numsub', NumpadMultiply: 'nummult', NumpadDivide: 'numdiv', NumpadDecimal: 'numdec',
};

/** A pressed key as Electron writes shortcuts, or why it cannot be one. */
export function shortcutOf(e: { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey?: boolean }, mac = MAC): { keys: string } | { problem: string } | null {
  const m = /^(?:Key([A-Z])|Digit(\d)|(F\d{1,2})|Numpad(\d))$/.exec(e.code);
  const main = m ? (m[1] ?? m[2] ?? m[3] ?? `num${m[4]}`) : NAMED[e.code];
  if (!main) return /^(Control|Alt|Shift|Meta)/.test(e.code) ? null : { problem: '這個鍵不能當快捷鍵' };
  const mods = [mac && e.metaKey && 'Command', e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean) as string[];
  if (!mods.length && !/^(F\d|num)/.test(main)) return { problem: `單獨一個字母或數字會打不了字，請加上 Ctrl、${mac ? 'Option' : 'Alt'} 或 Shift` };
  if (mods.join() === 'Shift' && !/^(F\d|num)/.test(main)) return { problem: `只加 Shift 會擋到打字，請加上 Ctrl 或 ${mac ? 'Option' : 'Alt'}` };
  return { keys: [...mods, main].join('+') };
}

const VALID = /^(?:(?:Command|Control|Alt|Shift)\+){0,4}(?:[A-Z0-9]|F\d{1,2}|num\d|numadd|numsub|nummult|numdiv|numdec|Space|Home|End|PageUp|PageDown|Insert|Delete|Up|Down|Left|Right)$/;

export const cleanKey = (v: unknown, d: string): string => (typeof v === 'string' && VALID.test(v) ? v : d);

export function cleanKeys(v: unknown, d: Record<TrackKey, string>): Record<TrackKey, string> {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const out = { ...d };
  for (const k of Object.keys(d) as TrackKey[]) if (typeof o[k] === 'string' && VALID.test(o[k])) out[k] = o[k];
  // two actions on one shortcut: only the first would work, so take the usual ones
  return new Set(Object.values(out)).size === Object.keys(d).length ? out : d;
}

const WORDS: Record<string, string> = { Control: 'Ctrl', Space: '空白鍵', Up: '↑', Down: '↓', Left: '←', Right: '→', numadd: '數字鍵 +', numsub: '數字鍵 -', nummult: '數字鍵 *', numdiv: '數字鍵 /', numdec: '數字鍵 .' };
export const keyName = (keys: string, mac = MAC): string => keys.split('+').map((k) => (mac && k === 'Alt' ? 'Option' : WORDS[k]) ?? k.replace(/^num(\d)$/, '數字鍵 $1')).join('+');

/** Everything that floats is locked or unlocked with this. */
export const LOCK_KEYS = keyName('Control+Alt+L');
export const TRAY = MAC ? '選單列' : '系統匣';
