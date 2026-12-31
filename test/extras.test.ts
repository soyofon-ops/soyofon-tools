import { describe, expect, it } from 'vitest';
import { counted, readMcps, readPlugins, readSkills, unsure } from '../src/shared/extras';

const server = (name: string, source: string, more = {}) => ({ name, source, status: 'connected', config: { type: 'stdio', command: '/usr/bin/node', args: ['--key', 'SECRET'], env: { KEY: 'SECRET' } }, tools: [{ name: 'hello' }], ...more });

describe('MCP servers', () => {
  it('says whose they are and never what they are told', () => {
    const all = readMcps([
      server('mine', 'user'), server('plugin:gitlab:api', 'plugin', { status: 'needs-auth', config: { type: 'http', url: 'https://u:SECRET@gitlab.com/mcp?token=SECRET', headers: { a: 'SECRET' } } }),
      server('claude.ai Calendar', 'claudeai', { status: 'failed', error: 'SECRET' }), server('desk', 'sdk'), server('winner', 'user', { config: { command: 'C:\\tools\\run.exe' } }), {}, null,
    ], ['gitlab'], null);
    expect(all.map((m) => [m.name, m.state, m.at, m.source])).toEqual([
      ['mine', 'on', 'node', { from: 'user' }], ['api', 'login', 'gitlab.com', { from: 'plugin', name: 'gitlab' }], ['Calendar', 'failed', 'node', { from: 'claudeai' }], ['winner', 'on', 'run.exe', { from: 'user' }],
    ]);
    expect(JSON.stringify(all)).not.toContain('SECRET');
  });
  it('takes from a folder only what is its own, and tells what still needs a yes', () => {
    const own = readMcps([server('mine', 'user'), server('here', 'local'), server('shared', 'project')], [], 'app');
    expect(own.map((m) => m.name)).toEqual(['here', 'shared']);
    expect(unsure({ mcpServers: { shared: {}, fresh: { command: 'npx', args: ['SECRET'] } } }, own, 'app')).toEqual([{ name: 'fresh', state: 'unsure', at: 'npx', source: { from: 'folder', name: 'app' }, tools: [] }]);
    expect(unsure(null, own, 'app')).toEqual([]);
  });
});

it('lists the skills of the user, not those of Claude Code', () => {
  const all = [{ name: 'notes', description: 'Writes notes (user)', source: 'user' }, { name: 'kit:tdd', description: '(kit) Tests first' }, { name: 'init', description: 'x', builtin: true }, { name: 'compact', description: 'x' }, { name: 'mcp__a__b', description: 'x' }, { name: 'build', description: 'b (project)' }];
  expect(readSkills(all, ['kit'], null)).toEqual([{ name: 'notes', about: 'Writes notes', source: { from: 'user' } }, { name: 'tdd', about: 'Tests first', source: { from: 'plugin', name: 'kit' } }]);
  expect(readSkills(all, ['kit'], 'app')).toEqual([{ name: 'build', about: 'b', source: { from: 'folder', name: 'app' } }]);
});

it('lists each plugin once and counts what is in those that are on', () => {
  const all = readPlugins([{ id: 'kit@shop', version: '1.2.0', enabled: false }, { id: 'kit@shop', version: '1.2.0', enabled: true, installPath: '/kit' }, { id: 'old@shop', version: 'unknown', enabled: false }, 'x'], (p) => (p === '/kit' ? 'A kit' : ''));
  expect(counted(all, [], readSkills([{ name: 'kit:tdd' }], ['kit'], null))).toEqual([
    { name: 'kit', market: 'shop', version: '1.2.0', on: true, about: 'A kit', skills: 1, mcps: 0 },
    { name: 'old', market: 'shop', version: '', on: false, about: '', skills: null, mcps: null },
  ]);
});
