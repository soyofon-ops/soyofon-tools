// Stands in for www.fflogs.com, so importing can be tried without a key and without the network. The report is made up.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { join } from 'node:path';

const SECRET = 'right-secret';
const PLAYERS = [['PlayerH', 'Pictomancer', 202_000], ['PlayerA', 'Warrior', 312_000], ['PlayerC', 'WhiteMage', 204_000], ['PlayerB', 'Paladin', 306_000], ['PlayerD', 'Scholar', 201_000], ['PlayerE', 'Samurai', 213_000], ['PlayerF', 'Monk', 215_000], ['PlayerG', 'Dancer', 208_000]];
const idOf = (job) => PLAYERS.findIndex((p) => p[1] === job) + 1;
const NAMES = ['Attack', 'Extraplanar Pursuit', 'Great Divide', 'Millennial Decay', 'Reprisal', 'Shake It Off', 'Damnation', 'Bloodwhetting', 'Divine Veil', 'Guardian', 'Holy Sheltron', 'Temperance', 'Divine Caress', 'Divine Benison', 'Aquaveil', 'Sacred Soil', 'Fey Illumination', 'Expedient', 'Feint', 'Shield Samba', 'Addle', 'Tempera Coat', 'Tempera Grassa', 'Heavy Swing', 'Windfang', 'Stonefang', 'Weal of Stone', 'Ultraviolent Ray', 'Gleaming Beam', 'Made Up Attack'];
const ability = (name) => NAMES.indexOf(name) + 1;
const LENGTH = 422;
const START = 60_000;
const at = (t) => START + Math.round(t * 1000);

const CASTS = [['Warrior', 'Reprisal', 60], ['Warrior', 'Shake It Off', 100], ['Warrior', 'Damnation', 130], ['Warrior', 'Heavy Swing', 2.5], ['Paladin', 'Reprisal', 90], ['Paladin', 'Divine Veil', 95], ['Paladin', 'Guardian', 140], ['WhiteMage', 'Temperance', 120], ['WhiteMage', 'Divine Caress', 120, 8], ['WhiteMage', 'Divine Benison', 60], ['Scholar', 'Sacred Soil', 45], ['Scholar', 'Fey Illumination', 120], ['Scholar', 'Expedient', 180], ['Samurai', 'Feint', 90], ['Monk', 'Feint', 100], ['Dancer', 'Shield Samba', 90], ['Pictomancer', 'Addle', 90], ['Pictomancer', 'Tempera Coat', 120], ['Pictomancer', 'Tempera Grassa', 120, 1]]
  .flatMap(([job, name, every, late = 0], i) => Array.from({ length: Math.floor((LENGTH - 9) / every) }, (_, n) => ({ timestamp: at(9 + (i % 5) + n * every + late), type: 'cast', sourceID: idOf(job), targetID: name === 'Divine Benison' ? idOf(n % 2 ? 'Paladin' : 'Warrior') : 50, abilityGameID: ability(name) }))).sort((a, b) => a.timestamp - b.timestamp);

const DAMAGE = Array.from({ length: 26 }, (_, i) => i).flatMap((i) => {
  const t = 12 + i * 15.7;
  const tank = i % 4 === 1;
  const name = tank ? 'Great Divide' : i % 3 ? 'Extraplanar Pursuit' : 'Millennial Decay';
  return PLAYERS.flatMap(([, job, max], n) => {
    if (tank && job !== (i % 8 === 1 ? 'Warrior' : 'Paladin')) return [];
    const amount = tank ? 197_000 : 84_000 + ((i * 7919 + n * 1931) % 52_000);
    const e = { sourceID: 50, targetID: n + 1, abilityGameID: ability(name), packetID: i * 10 + n, amount, targetResources: { hitPoints: 1, maxHitPoints: max } };
    return [{ ...e, timestamp: at(t), type: 'calculateddamage' }, { ...e, timestamp: at(t + 0.6), type: 'damage' }];
  });
}).concat(Array.from({ length: 120 }, (_, i) => ({ timestamp: at(3 + i * 3.2), type: 'damage', sourceID: 50, targetID: 2, abilityGameID: ability('Attack'), amount: 21_000 }))).sort((a, b) => a.timestamp - b.timestamp);

// a fight as crowded as real ones are: something hits every second
const CROWDED = 60;
const CROWDED_START = 500_000;
const CROWD = Array.from({ length: CROWDED - 5 }, (_, i) => ({ timestamp: CROWDED_START + 3000 + i * 1000, type: 'damage', sourceID: 50, targetID: 1 + (i % 8), abilityGameID: ability(['Windfang', 'Stonefang', 'Weal of Stone', 'Ultraviolent Ray', 'Gleaming Beam', 'Made Up Attack', 'Great Divide'][i % 7]), amount: 90_000 + i * 700, targetResources: { hitPoints: 1, maxHitPoints: 210_000 } }));

const fight = (id, start, seconds, kill, left) => ({ id, name: 'Howling Blade', encounterID: 100, difficulty: 101, kill, bossPercentage: left, startTime: start, endTime: start + seconds * 1000, friendlyPlayers: PLAYERS.map((_, i) => i + 1) });
const REPORT = {
  title: 'made up', startTime: Date.parse('2026-12-28T21:00:00+08:00'),
  fights: [fight(3, 10_000, 40, false, 71.2), { ...fight(4, 52_000, 5, null, null), encounterID: 0 }, fight(7, START, LENGTH, true, 0.01), fight(8, CROWDED_START, CROWDED, false, 88)],
  masterData: { actors: [...PLAYERS.map(([name, subType], i) => ({ id: i + 1, name, type: 'Player', subType, petOwner: null })), { id: 50, name: 'Howling Blade', type: 'NPC', subType: 'Boss', petOwner: null }], abilities: NAMES.map((name, i) => ({ gameID: i + 1, name })) },
};

function events(query, { start, fight: id }) {
  const casts = query.includes('dataType: Casts');
  const all = (id === 8 ? (casts ? [] : CROWD) : casts ? CASTS : DAMAGE).filter((e) => e.timestamp >= start);
  // small pages, so that going on to the next one is tried too
  const next = all[100]?.timestamp ?? null;
  return { data: next === null ? all : all.filter((e) => e.timestamp < next), nextPageTimestamp: next };
}

/** Resolves to its port. */
export function fakeFFLogs(dir) {
  const [key, cert] = ['key.pem', 'cert.pem'].map((f) => join(dir, f));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=www.fflogs.com', '-keyout', key, '-out', cert], { stdio: 'ignore' });
  const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (q, s) => {
    let body = '';
    q.on('data', (d) => { body += d; }).on('end', () => {
      const say = (status, value) => s.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
      if (q.url === '/oauth/token') { const ok = Buffer.from((q.headers.authorization ?? '').split(' ')[1] ?? '', 'base64').toString().endsWith(`:${SECRET}`); say(ok ? 200 : 401, ok ? { access_token: 'pass', expires_in: 3600 } : { error: 'invalid_client' }); return; }
      if (q.url !== '/api/v2/client' || q.headers.authorization !== 'Bearer pass') { say(401, { error: 'Unauthenticated.' }); return; }
      const { query, variables } = JSON.parse(body);
      if (variables.code !== 'aBcD1234eFgH5678') { say(200, { errors: [{ message: 'You do not have permission to view this report.' }], data: { reportData: { report: null } } }); return; }
      say(200, { data: { reportData: { report: query.includes('events(') ? { events: events(query, variables) } : REPORT } } });
    });
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => { server.unref(); done(server.address().port); }));
}
