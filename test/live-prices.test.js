import test from 'node:test';
import assert from 'node:assert/strict';
import {parseVerizon, createPriceService} from '../api/prices.js';
import {comparePublishedPrices} from '../public/prices.js';

const fixture = '<table>' +
  ['5G Home', '5G Home Plus', '5G Home Ultimate'].map((name, i) =>
    '<tr><td>' + name + '</td><td>25–85 Mbps download and 5–10 Mbps upload</td><td>$' +
      [60, 70, 85][i] + '/mo (as low as $35/mo with mobile + AutoPay)</td></tr>'
  ).join('') + '</table><p>Prices shown include a $10 Auto Pay discount.</p>' +
  '<p>All plans include unlimited data with no overage fees.</p>' +
  '<p>All plans are month-to-month with no annual contract.</p>';

test('extracts only standalone AutoPay rates, not bundle advertisements', () => {
  const result = parseVerizon('<p>As low as $35/mo!</p>' + fixture, new Date('2026-01-01Z'));
  assert.deepEqual(result.plans.map(p => p.monthly), [60, 70, 85]);
  assert.equal(result.checkedAt, '2026-01-01T00:00:00.000Z');
  assert.ok(result.plans[0].policy.data);
  assert.ok(result.plans[0].policy.contract);
  assert.equal(result.plans[0].policy.priceGuarantee, null);
  assert.ok(result.plans.every(p => p.starting));
});

test('rejects ambiguous, missing or changed pricing context', () => {
  assert.throws(() => parseVerizon(fixture.replace('$10 Auto Pay', '$5 Auto Pay')));
  assert.throws(() => parseVerizon(fixture.replace('5G Home Ultimate', 'Unknown')));
  assert.throws(() => parseVerizon(fixture + fixture));
  assert.throws(() => parseVerizon(fixture.replace('$60/mo', '$999/mo')));
});

test('refresh service coalesces concurrent requests and caches success', async () => {
  let calls = 0, now = Date.parse('2026-01-01T00:00:00Z');
  const refresh = createPriceService({clock: () => now, fetcher: async () => {
    calls++;
    return new Response(fixture, {headers:{'Content-Type':'text/html'}});
  }});
  const [a,b] = await Promise.all([refresh(), refresh()]);
  assert.deepEqual(a,b);
  assert.equal(a.status,'refreshed');
  assert.equal(calls,1);
  await refresh();
  assert.equal(calls,1);
  now += 6*60*60*1000 + 1;
  await refresh();
  assert.equal(calls,2);
});

test('errors never masquerade as a successful refresh and are cached briefly', async () => {
  let calls = 0;
  const refresh = createPriceService({fetcher: async () => {calls++; return new Response('Blocked',{status:403});}});
  const a = await refresh();
  assert.deepEqual(a, {status:'source_unavailable',catalogs:[]});
  await refresh();
  assert.equal(calls,1);
});

test('live adapter replaces only its matching provider and preserves dated fallback', () => {
  const providers = [{name:'Verizon',technology:'5G Home Internet'},{name:'T-Mobile',technology:'Fixed Wireless'}];
  const live = parseVerizon(fixture.replace('$60/mo','$65/mo'));
  const rows = comparePublishedPrices(providers,24,[live]);
  const verizon = rows.find(x => x.name==='5G Home');
  assert.equal(verizon.monthly,65);
  assert.equal(verizon.priceStatus,'refreshed');
  assert.ok(verizon.checkedAt);
  assert.equal(verizon.total,null);
  const fallback = rows.find(x => x.name==='Rely');
  assert.equal(fallback.priceStatus,'snapshot');
  assert.equal(fallback.checkedAt,null);
});
