import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTMobile,createPriceService} from '../api/prices.js';
import {comparePublishedPrices} from '../public/prices.js';
import {switchingDelta,compareSpeed} from '../public/engine.js';
import {createGuard,parseBody} from '../lib/request-guard.js';

// Synthetic markup modeled on the published broadband labels, not real address data.
const fixture = ['Rely','Amplified','All In'].map((name,i) => {
  const price=60+10*i;
  return '<section><h3>'+name+' Home Internet</h3><p>Monthly Price $'+price+
    '</p><h4>Monthly Price</h4><p>1 line $'+price+'</p><p>This monthly price is not an introductory rate and does not require a yearly contract. Does not include AutoPay or other discounts.</p>'+
    '<p>Regulatory programs / Telco recovery fee $2.60</p><p>Device connection charge $35</p><p>Early termination fee $0</p>'+
    '<p>Typical Download Speed 133 – 354 Mbps (5G)</p><p>Typical Upload Speed 12 – 55 Mbps (5G)</p><p>Typical Latency 16 – 28 ms</p>'+
    '<p>Data Included with Monthly Price Unlimited</p><p>Charges for Additional Data Usage $0</p><p>Unique plan identifier: TESTLABEL'+i+'</p></section>';
}).join('');
test('T-Mobile uses undiscounted label prices and disclosed fees, not promotional banners',()=>{
  const catalog=parseTMobile('<p>Get internet for $35!</p>'+fixture,new Date('2026-01-01Z'));
  assert.deepEqual(catalog.plans.map(x=>x.monthly),[60,70,80]);
  assert.deepEqual(catalog.plans[0].typicalDown,[133,354]);
  assert.equal(catalog.plans[0].recurringFee,2.6);
  assert.ok(catalog.plans[0].policy.data);
  assert.ok(catalog.plans[0].policy.contract);
  assert.equal(catalog.plans[0].policy.priceGuarantee,null);
  const rows=comparePublishedPrices([{name:'T-Mobile',technology:'Fixed Wireless'}],12,[catalog]);
  assert.equal(rows[0].total,786.2);
  assert.equal(rows[0].priceStatus,'refreshed');
});
test('T-Mobile rejects conflicting, discounted and incomplete labels',()=>{
  assert.throws(()=>parseTMobile(fixture.replace('1 line $60','1 line $35')));
  assert.throws(()=>parseTMobile(fixture.replace('Device connection charge $35','Connection fee varies')));
  assert.throws(()=>parseTMobile(fixture+fixture.replaceAll('$60','$61')));
  assert.throws(()=>parseTMobile(fixture.replace('Typical Upload Speed 12 – 55','Typical Upload Speed 55 – 12')));
  assert.equal(parseTMobile(fixture+fixture).plans.length,3);
});
test('an adapter failure cannot turn into a successful source check',async()=>{
  const fetcher=async()=>new Response(fixture.replace('Early termination fee $0',''),{headers:{'Content-Type':'text/html'}});
  const refresh=createPriceService({source:'https://example.com/',parser:parseTMobile,fetcher});
  const result=await refresh();
  // Unknown optional contract detail does not invalidate otherwise valid pricing.
  assert.equal(result.status,'refreshed');
  assert.equal(result.catalogs[0].plans[0].policy.contract,null);
  const failure=createPriceService({parser:parseTMobile,fetcher:async()=>new Response('missing',{headers:{'Content-Type':'text/html'}})});
  assert.equal((await failure()).status,'source_unavailable');
});
test('switching comparisons include retained charges and exit fees',()=>{
  assert.equal(switchingDelta({bill:100,total:720,retained:20,exitFee:50,months:12}),190);
  assert.equal(switchingDelta({bill:100,total:720,retained:101,months:12}),null);
  assert.equal(switchingDelta({bill:null,total:720,months:12}),null);
  assert.equal(switchingDelta({bill:50,total:720,months:12}),-120);
  assert.equal(compareSpeed(100,[50,75]),'below');
  assert.equal(compareSpeed(100,[100,150]),'overlaps');
  assert.equal(compareSpeed(100,[110,150]),'above');
});
test('admission limits concurrency and request budgets without retaining identifiers',async()=>{
  let now=0,release;
  const guard=createGuard({limit:2,concurrency:1,clock:()=>now});
  const first=guard(()=>new Promise(resolve=>release=resolve));
  await assert.rejects(guard(async()=>1),e=>e.status===429&&e.retryAfter===5);
  release(1);assert.equal(await first,1);
  assert.equal(await guard(async()=>2),2);
  await assert.rejects(guard(async()=>3),e=>e.status===429);
  now=60000;assert.equal(await guard(async()=>4),4);
  now=120000;await assert.rejects(guard(async()=>{throw Error('upstream');}));
  assert.equal(await guard(async()=>5),5);
});
test('request bodies are size and type checked',()=>{
  assert.deepEqual(parseBody('{"query":"sample"}'),{query:'sample'});
  for(const v of [null,[],42,'bad'])assert.throws(()=>parseBody(v),e=>e.status===400);
  assert.throws(()=>parseBody({query:'a'.repeat(2048)}),e=>e.status===413);
});
