import { describe, expect, it } from 'vitest';
import { cleanGreets, GREETINGS, PLAIN, pickGreet, readGreets, YOU } from '../src/shared/greet';
import { cleanSettings, DEFAULT_SETTINGS, greetingsOf, STYLES } from '../src/shared/secretary';

const as = (style: string, greets = DEFAULT_SETTINGS.greets) => ({ persona: { ...DEFAULT_SETTINGS.persona, style }, greets });

describe('what she says when she is clicked', () => {
  it('every ready-made character has its own lines, with and without a name for the user', () => {
    expect(Object.keys(GREETINGS)).toEqual(STYLES.map((s) => s.name));
    for (const s of STYLES) {
      const { lines, own } = greetingsOf(as(` ${s.text}\n`));
      expect(own).toBe(true);
      expect(lines).toBe(GREETINGS[s.name]);
      expect(readGreets(lines.join('\n'))).toEqual(lines);
      expect(lines.some((l) => l.includes(YOU))).toBe(true);
    }
  });

  it('a character the user wrote has plain lines until its own are there', () => {
    const greets = { style: '海盜船長', lines: ['啊哈', '說吧', '上船'] };
    expect(greetingsOf(as('海盜船長'))).toEqual({ lines: PLAIN, own: false });
    expect(greetingsOf(as('海盜船長 ', greets))).toEqual({ lines: greets.lines, own: true });
    // written for other words
    expect(greetingsOf(as('海盜船長，但很溫柔', greets)).own).toBe(false);
    // nothing to think of lines for
    expect(greetingsOf(as('  ')).own).toBe(true);
  });

  it('never repeats the last one, and leaves out the name when there is none', () => {
    const lines = ['一', '二', `${YOU}，三`];
    for (let r = 0; r < 1; r += 0.05) {
      expect(pickGreet(lines, '', '一', () => r)).toBe('二');
      expect(['一', '老闆，三']).toContain(pickGreet(lines, ' 老闆 ', '二', () => r));
    }
    expect(pickGreet(['一'], '', '一')).toBe('一');
  });

  it('reads what Claude wrote without numbers, quotes and remarks', () => {
    expect(readGreets('以下是招呼語：\n1. 啊哈，說吧！\n- 「上船了沒？」\n[[開心]]要去哪？\n{稱呼}，揚帆！\n{名字}你好\n要去哪？')).toEqual(['啊哈，說吧！', '上船了沒？', '要去哪？', '{稱呼}，揚帆！']);
    expect(readGreets('抱歉，我沒辦法。')).toBeNull();
    expect(readGreets(`一\n二\n${YOU}三\n${YOU}四`)).toBeNull();
  });

  it('is kept in the settings, and older settings are read as before', () => {
    const greets = { style: '海盜', lines: ['啊哈', '說吧', '上船'] };
    expect(cleanSettings(JSON.parse(JSON.stringify({ ...DEFAULT_SETTINGS, greets }))).greets).toEqual(greets);
    const { greets: _, ...old } = { ...DEFAULT_SETTINGS, persona: { name: '螢', callMe: '老闆', style: '海盜' } };
    expect(cleanSettings(old)).toEqual({ ...old, greets: null });
    expect(cleanGreets({ style: '海盜', lines: 'x' })).toBeNull();
  });
});
