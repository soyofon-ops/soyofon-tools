import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ screen: { getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }), getCursorScreenPoint: () => ({ x: 0, y: 0 }) } }));
const { BubbleWindow } = await import('../src/main/secretary/bubble');

function setUp(words = true) {
  let said = 0;
  const now = { busy: false };
  const win = { hide: vi.fn(), showInactive: vi.fn(), setAlwaysOnTop: vi.fn(), setIgnoreMouseEvents: vi.fn(), setBounds: vi.fn(), setFocusable: vi.fn(), setSkipTaskbar: vi.fn(), blur: vi.fn(), focus: vi.fn(), once: vi.fn(), on: vi.fn(), isFocused: () => true, isVisible: () => true, isDestroyed: () => false, webContents: { send: vi.fn(), on: vi.fn() } };
  const bubble = new BubbleWindow({
    create: () => win as never, frame: () => ({ x: 1500, y: 500, width: 340, height: 480 }), shown: () => 100, words: () => words, pinned: () => true, ask: () => null, news: () => null,
    looks: () => ({ name: '秘書', style: 'glass', opacity: 100, locked: false, busy: now.busy, bots: [] }), greet: () => `第 ${++said} 句`, typing: () => {}, turned: () => {}, hold: () => {},
  });
  return { bubble, now, win };
}

describe('the bubble to type in', () => {
  it('puts the field away once something is sent, and stays for the answer without a flicker', () => {
    const { bubble, now, win } = setUp();
    bubble.speak();
    bubble.type(true);
    now.busy = true;
    bubble.close();
    expect(bubble.view()?.input).toBe(false);
    expect(bubble.listening).toBe(false);
    expect(win.blur).toHaveBeenCalled();
    bubble.show({ kind: 'think' });
    expect(bubble.open).toBe(true);
    expect(win.hide).not.toHaveBeenCalled();
    now.busy = false;
    bubble.show({ kind: 'none' });
    expect(bubble.open).toBe(false);
  });
  it('comes back while she is at work, so that she can be stopped', () => {
    const { bubble, now } = setUp();
    now.busy = true;
    bubble.show({ kind: 'think' });
    bubble.speak();
    expect(bubble.view()).toMatchObject({ input: true, busy: true });
  });
  it('keeps to one greeting while it is open, and has another the next time', () => {
    const { bubble } = setUp();
    bubble.speak();
    bubble.speak();
    expect(bubble.view()?.greet).toBe('第 1 句');
    bubble.close();
    bubble.speak();
    expect(bubble.view()?.greet).toBe('第 2 句');
  });
  it('goes away altogether when her words are not shown beside her', () => {
    const { bubble, now } = setUp(false);
    bubble.speak();
    now.busy = true;
    bubble.close();
    expect(bubble.open).toBe(false);
  });
});
