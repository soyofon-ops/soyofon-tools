// Puts dist/DesktopTools-update.zip on the branch `updates` of origin, as a commit after the ones before it.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const env = { ...process.env, GIT_INDEX_FILE: join(mkdtempSync(join(tmpdir(), 'publish-')), 'index') };
const git = (...a) => execFileSync('git', a, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

let before = [];
if (git('ls-remote', 'origin', 'refs/heads/updates')) {
  git('fetch', '--quiet', '--depth', '1', 'origin', 'refs/heads/updates');
  before = ['-p', git('rev-parse', 'FETCH_HEAD')];
}
const folder = mkdtempSync(join(tmpdir(), 'publish-'));
copyFileSync('dist/DesktopTools-update.zip', join(folder, 'pack'));
writeFileSync(join(folder, 'version'), version);
// built without touching the files that are checked out
for (const [name, from] of [['DesktopTools-update.zip', 'pack'], ['version.txt', 'version']]) git('update-index', '--add', '--cacheinfo', `100644,${git('hash-object', '-w', '--no-filters', join(folder, from))},${name}`);
const who = ['-c', 'user.name=desktop-tools', '-c', 'user.email=desktop-tools@users.noreply.github.com'];
const commit = git(...who, 'commit-tree', git('write-tree'), ...before, '-m', `Update ${version}`);
git('push', '--quiet', 'origin', `${commit}:refs/heads/updates`);
console.log(`published ${version}`);
