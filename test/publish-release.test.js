import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, delimiter, dirname} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const script = fileURLToPath(new URL('../scripts/publish-release.sh', import.meta.url));
const toolsAvailable = ['bash', 'jq', 'shasum'].every(tool => spawnSync(tool, ['--version']).status === 0);
const options = {skip: toolsAvailable ? false : 'requires the Bash, jq and shasum used by the GitHub runner'};
const packageName = 'internet-deal-finder-0.4.0.tgz';
const digest = data => createHash('sha256').update(data).digest('hex');

function runRelease(t, mode, tag = 'v0.4.0') {
  const root = mkdtempSync(join(tmpdir(), 'release-retry-case-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const manifest = `${digest('fixture bytes')}  ${packageName}\n`;
  writeFileSync(join(root, packageName), 'fixture bytes');
  writeFileSync(join(root, 'SHA256SUMS'), manifest);
  const asset = (name, contents) => ({name, state: 'uploaded', digest: 'sha256:' + digest(contents)});
  const packageAsset = asset(packageName, 'fixture bytes');
  const checksumAsset = asset('SHA256SUMS', manifest);
  const draft = {id: 91, tag_name: tag, draft: true};
  const cases = {
    new: {},
    delayedDraft: {delayedDraftReads: 2},
    partial: {release: draft, assets: [packageAsset]},
    complete: {release: draft, assets: [packageAsset, checksumAsset]},
    conflict: {release: draft, assets: [asset('SHA256SUMS', 'different checksums')]},
    unknown: {release: draft, assets: [{...packageAsset, digest: null}]},
    unexpected: {release: draft, assets: [packageAsset, asset('unrelated.txt', 'unexpected')]},
    incomplete: {release: draft, assets: [{...packageAsset, state: 'starter'}]},
    published: {release: {...draft, draft: false}, assets: [packageAsset, checksumAsset]},
    publishedMissing: {release: {...draft, draft: false}, assets: [checksumAsset]},
    corruptLocal: {release: draft, assets: []},
    rejectedUpload: {release: draft, assets: [], rejectUpload: true}
  };
  const statePath = join(root, 'state.json');
  writeFileSync(statePath, JSON.stringify({...cases[mode], writes: []}));
  if (mode === 'corruptLocal') writeFileSync(join(root, packageName), 'changed');
  writeFileSync(join(root, 'gh'), `#!/usr/bin/env node
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const statePath = process.env.FIXTURE_STATE;
const state = JSON.parse(fs.readFileSync(statePath));
const args = process.argv.slice(2);
const [group, action, tag] = args;
if (group === 'api') {
  const endpoint = args.at(-1);
  if (endpoint.endsWith('/assets?per_page=100')) console.log(JSON.stringify([state.assets ?? []]));
  else if (endpoint.endsWith('/releases?per_page=100')) {
    if (state.release && state.delayedDraftReads > 0) {
      state.delayedDraftReads--;
      fs.writeFileSync(statePath, JSON.stringify(state));
      console.log(JSON.stringify([[]]));
    } else console.log(JSON.stringify([state.release ? [state.release] : []]));
  }
  else process.exit(2);
  process.exit(0);
}
if (group !== 'release') process.exit(2);
state.writes.push(args.slice(1));
if (action === 'create') {
  state.release = {id: 91, tag_name: tag, draft: true};
} else if (action === 'upload') {
  if (args.includes('--clobber')) process.exit(2);
  if (!state.rejectUpload) {
    state.assets ??= [];
    for (const file of args.slice(5)) {
      const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      state.assets.push({name: path.basename(file), digest: 'sha256:' + digest, state: 'uploaded'});
    }
  }
} else if (action === 'edit') {
  state.release.draft = false;
} else process.exit(2);
fs.writeFileSync(statePath, JSON.stringify(state));
`, {mode: 0o755});
  writeFileSync(join(root, 'sleep'), '#!/usr/bin/env bash\nexit 0\n', {mode: 0o755});
  const result = spawnSync('bash', [script, tag, 'fixture/repo', root], {encoding: 'utf8', env: {
    PATH: [root, dirname(process.execPath), process.env.PATH].join(delimiter),
    FIXTURE_STATE: statePath
  }});
  return {...result, state: JSON.parse(readFileSync(statePath, 'utf8'))};
}

test('a retry reuses matching draft assets and only uploads missing files', options, t => {
  const result = runRelease(t, 'partial');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.state.writes, [
    ['upload', 'v0.4.0', '--repo', 'fixture/repo', './SHA256SUMS'],
    ['edit', 'v0.4.0', '--repo', 'fixture/repo', '--draft=false']
  ]);
});

test('new prereleases are created as drafts before attested assets are published', options, t => {
  const result = runRelease(t, 'new', 'v0.4.0-rc.1');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.state.writes.map(([action]) => action), ['create', 'upload', 'edit']);
  assert.ok(result.state.writes[0].includes('--draft'));
  assert.ok(result.state.writes[0].includes('--verify-tag'));
  assert.ok(result.state.writes[0].includes('--prerelease'));
  assert.equal(result.state.release.draft, false);
});

test('matching completed drafts finalize and published releases remain untouched', options, t => {
  const complete = runRelease(t, 'complete');
  assert.equal(complete.status, 0, complete.stderr);
  assert.deepEqual(complete.state.writes.map(([action]) => action), ['edit']);
  const published = runRelease(t, 'published');
  assert.equal(published.status, 0, published.stderr);
  assert.deepEqual(published.state.writes, []);
});

test('bad or unexpected assets fail before any release writes', options, t => {
  for (const mode of ['conflict', 'unknown', 'unexpected', 'incomplete', 'publishedMissing', 'corruptLocal']) {
    const result = runRelease(t, mode);
    assert.notEqual(result.status, 0, mode);
    assert.deepEqual(result.state.writes, [], mode);
  }
});

test('a draft stays unpublished if an upload is missing on recheck', options, t => {
  const result = runRelease(t, 'rejectedUpload');
  assert.notEqual(result.status, 0);
  assert.deepEqual(result.state.writes.map(([action]) => action), ['upload']);
  assert.equal(result.state.release.draft, true);
});

test('a newly created draft can take several reads to become visible', options, t => {
  const result = runRelease(t, 'delayedDraft');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.state.writes.map(([action]) => action), ['create', 'upload', 'edit']);
  assert.equal(result.state.release.draft, false);
});
