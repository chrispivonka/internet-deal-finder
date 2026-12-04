import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';

const yaml = readFileSync(new URL('../.github/workflows/owner-auto-merge.yml', import.meta.url), 'utf8');
const candidate = yaml.match(/^        id: candidate\n[\s\S]*?^        run: \|\n((?:^ {10}[^\n]*\n)+)/m)?.[1].replace(/^ {10}/gm, '');
assert.ok(candidate, 'find the exact candidate script that Actions runs');
const toolsAvailable = ['bash', 'jq'].every(tool => spawnSync(tool, ['--version']).status === 0);
const options = {skip: toolsAvailable ? false : 'requires the Bash and jq used by the GitHub runner'};

const repositoryId = 1482342818;
const ownerId = 6313018;
const branch = 'owner-auto/example';
const sha = 'a'.repeat(40);
const ownerPullRequest = {
  number: 42,
  state: 'open',
  draft: false,
  user: {id: ownerId},
  base: {ref: 'main', repo: {id: repositoryId}},
  head: {ref: branch, sha, repo: {id: repositoryId}}
};

function runCandidate(t, response, overrides = {}) {
  const temp = mkdtempSync(join(tmpdir(), 'owner-merge-case-'));
  t.after(() => rmSync(temp, {recursive: true, force: true}));
  const output = join(temp, 'output');
  const apiLog = join(temp, 'api');
  writeFileSync(output, '');
  writeFileSync(apiLog, '');
  const fixture = typeof response === 'string' ? response : JSON.stringify(response);
  const result = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', `
    gh() {
      printf '%s\\n' "$*" >> "$MOCK_API_LOG"
      printf '%s\\n' "$MOCK_API_RESPONSE"
    }
    ${candidate}
  `], {encoding: 'utf8', env: {
    PATH: process.env.PATH,
    GITHUB_OUTPUT: output,
    GITHUB_REPOSITORY: 'chrispivonka/internet-deal-finder',
    GITHUB_REPOSITORY_OWNER: 'chrispivonka',
    GITHUB_REPOSITORY_ID: String(repositoryId),
    OWNER_ID: String(ownerId),
    HEAD_BRANCH: branch,
    HEAD_SHA: sha,
    MOCK_API_LOG: apiLog,
    MOCK_API_RESPONSE: fixture,
    ...overrides
  }});
  return {...result, output: readFileSync(output, 'utf8'), api: readFileSync(apiLog, 'utf8')};
}

test('owner candidate must match the tested commit and protected branch', options, t => {
  const result = runCandidate(t, [ownerPullRequest]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.output, 'number=42\n');
  assert.match(result.api, /head=chrispivonka:owner-auto\/example/);
});

test('owner merge skips foreign, forked, draft, stale, closed and ambiguous PRs', options, t => {
  const cases = {
    'foreign author': [{...ownerPullRequest, user: {id: 99}}],
    'fork': [{...ownerPullRequest, head: {...ownerPullRequest.head, repo: {id: 99}}}],
    'wrong base': [{...ownerPullRequest, base: {...ownerPullRequest.base, ref: 'staging'}}],
    'draft': [{...ownerPullRequest, draft: true}],
    'stale commit': [{...ownerPullRequest, head: {...ownerPullRequest.head, sha: 'b'.repeat(40)}}],
    'closed PR': [{...ownerPullRequest, state: 'closed'}],
    'duplicate candidate': [ownerPullRequest, {...ownerPullRequest, number: 43}]
  };
  for (const [description, response] of Object.entries(cases)) {
    const result = runCandidate(t, response);
    assert.equal(result.status, 0, description);
    assert.equal(result.output, '', description);
  }
});

test('owner merge never queries an ordinary branch or invalid SHA', options, t => {
  for (const overrides of [{HEAD_BRANCH: 'codex/automatic-plan-prices'}, {HEAD_SHA: 'invalid'}]) {
    const result = runCandidate(t, [ownerPullRequest], overrides);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.output, '');
    assert.equal(result.api, '');
  }
});

test('malformed API output fails closed', options, t => {
  const result = runCandidate(t, 'not JSON');
  assert.notEqual(result.status, 0);
  assert.equal(result.output, '');
});
