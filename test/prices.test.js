import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePublishedPrices} from '../public/prices.js';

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
