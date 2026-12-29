import { expect, it } from 'vitest';
import { version } from '../package.json';
import { NOTES, NOTES_OF } from '../src/shared/notes';

it('the notes are for this version alone', () => {
  expect(NOTES_OF, 'replace the whole list in src/shared/notes.ts, do not add to it').toBe(version);
  expect(NOTES.length).toBeGreaterThan(0);
  // an update file carries no more than 20 notes of 200 characters
  expect(NOTES.length).toBeLessThanOrEqual(20);
  for (const n of NOTES) expect(n.length).toBeLessThanOrEqual(200);
});
