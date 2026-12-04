import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePublishedPrices, createPublishedPriceCard} from '../public/prices.js';

test('published comparison includes known recurring and one-time fees', () => {
  const providers = [
    {name: 'Viasat Inc', technology: 'Satellite'},
    {name: 'T-Mobile', technology: '5G Home Internet'}
  ];
  const annual = comparePublishedPrices(providers, 12);
  const twoYears = comparePublishedPrices(providers, 24);
  assert.equal(annual.find(row => row.name === 'Essentials').total, 659.88);
  assert.equal(twoYears.find(row => row.name === 'Essentials').total, 1679.76);
  assert.equal(twoYears.find(row => row.name === 'Rely').total, 1235);
  assert.equal(twoYears[0].name, 'Rely');
});

test('unknown prices and post-promotion rates stay incomplete', () => {
  const results = comparePublishedPrices([
    {name: 'HughesNet', technology: 'Satellite'},
    {name: 'Starlink', technology: 'LEO Satellite'},
    {name: 'Independent ISP', technology: 'Cable'}
  ], 24);
  assert.equal(results[0].monthly, 39.99);
  assert.ok(results.every(row => row.total === null));
  assert.equal(results.find(row => row.provider === 'Starlink').monthly, undefined);
  assert.equal(results.find(row => row.provider === 'Independent ISP').source, undefined);
});

test('provider aliases are deduplicated and offers match the connection type', () => {
  const results = comparePublishedPrices([
    {name: 'Xfinity', technology: 'Cable (DOCSIS)'},
    {name: 'Comcast', technology: 'Cable'},
    {name: 'Xfinity', technology: 'Fiber'},
    {name: 'AT&T Internet', technology: 'Fixed Wireless'}
  ], 24);
  assert.equal(results.filter(row => row.name === '300 Mbps').length, 1);
  assert.equal(results.find(row => row.technology === 'Fiber').monthly, undefined);
  assert.equal(results.find(row => row.provider === 'AT&T Internet').name, 'Internet Air');
});


function priceCard(price, months, comparisons) {
  const node = (tag, text, className) => ({
    tag, text, className, children: [],
    append(...children) { this.children.push(...children); }
  });
  const money = amount => amount.toLocaleString('en-US', {style: 'currency', currency: 'USD'});
  return createPublishedPriceCard(price, months, node, money, comparisons);
}

function cardText(element) {
  return [element.text, ...element.children.flatMap(cardText)].filter(Boolean);
}

const fixtureProvider = {name: 'Xfinity', technology: 'Cable'};
const providerSource = 'https://example.test/plans';
const fixturePlan = {
  name: 'Intro Fiber',
  monthly: 40,
  promoMonths: 6
};

function fixturePrice(plan, months, asOf = '2026-12-03') {
  return comparePublishedPrices([fixtureProvider], months, [
    {provider: 'xfinity', technology: 'cable', source: providerSource, plans: [plan]}
  ], asOf)[0];
}

test('the price card labels a missing offer and retains the provider link', () => {
  const [row] = comparePublishedPrices([{name: 'Starlink', technology: 'Satellite'}], 24);
  const card = priceCard(row, 24);
  assert.ok(cardText(card).includes('Needs address verification'));
  assert.ok(cardText(card).includes('No published price available here.'));
  assert.equal(card.children[0].children.find(child => child.tag === 'a').href, row.source);
  assert.ok(!cardText(card).some(text => text.includes('$')));
});

test('an expired promotion shows a verification notice and no stale dollar amounts', () => {
  const plan = {...fixturePlan, regular: 70, expiresOn: '2026-12-03'};
  const active = cardText(priceCard(fixturePrice(plan, 24, '2026-12-03'), 24));
  assert.ok(active.includes('$40.00/mo'));
  assert.ok(active.includes('$1,500.00 over 24 months in known charges'));

  const expired = priceCard(fixturePrice(plan, 24, '2026-12-04'), 24);
  assert.ok(cardText(expired).includes('This promotion has ended. Confirm the current price with the provider.'));
  assert.ok(cardText(expired).includes('Needs address verification'));
  assert.ok(!cardText(expired).some(text => text.includes('$')));
  assert.equal(expired.children[0].children.find(child => child.tag === 'a').href, providerSource);
});

test('an unknown post-promotion rate displays the intro price without an incomplete total', () => {
  const text = cardText(priceCard(fixturePrice(fixturePlan, 24), 24));
  assert.ok(text.includes('$40.00/mo'));
  assert.ok(text.includes('First 6 months, confirm the rate after that'));
  assert.ok(!text.some(line => line.includes('24 months') || line.includes('$0.00')));
});

test('price cards retain refreshed disclosures and current-bill comparisons', () => {
  const plan = {...fixturePlan, regular: 70, recurringFee: 5, setup: 10,
    labelId: 'fixture-label', typicalDown: [200, 300], typicalUp: [20, 30], latency: [10, 20],
    policy: {data: 'Unlimited'}};
  const row = fixturePrice(plan, 24);
  const text = cardText(priceCard(row, 24, {
    speedNote: (down, up) => 'Ranges ' + down.join('/') + ' and ' + up.join('/'),
    savings: (total, months) => 100 * months - total,
    formatSavings: delta => 'Savings: ' + delta
  }));
  assert.ok(text.includes('Broadband label ID: fixture-label'));
  assert.ok(text.includes('Data allowance: Unlimited'));
  assert.ok(text.includes('$5.00/mo provider fees · $10.00 setup'));
  assert.ok(text.includes('Ranges 200/300 and 20/30; not a measured speed comparison.'));
  assert.ok(text.includes('Savings: 770; unverified offer'));
});
