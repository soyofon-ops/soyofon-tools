import { native } from './build';

/** Asks Windows whether some program fills the screen. It looks at the screen state only, not at the program. */
let ask: (() => boolean) | null = null;

export function prepare(): string | null {
  if (process.platform === 'darwin') return null;
  if (process.platform !== 'win32') return '這個系統不支援';
  if (ask) return null;
  try {
    const koffi = native('koffi') as typeof import('koffi');
    const query = koffi.load('shell32.dll').func('int __stdcall SHQueryUserNotificationState(_Out_ int *state)');
    ask = () => {
      const out = [0];
      // 2: a program fills the screen, 3: the same with exclusive Direct3D, 4: presentation mode
      return query(out) === 0 && out[0]! >= 2 && out[0]! <= 4;
    };
    ask();
    return null;
  } catch (e) {
    console.error(e);
    ask = null;
    return '讀不到 Windows 的全螢幕狀態，這個功能暫時不能用';
  }
}

export const isFullscreen = (): boolean => { try { return ask?.() ?? false; } catch { return false; } };
