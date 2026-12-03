import test from 'node:test';import assert from 'node:assert/strict';import {cost,rank,demo} from '../public/engine.js';import {lookup} from '../api/coverage.js';
test('promo expiry and equipment',()=>assert.equal(cost(demo[1],24),1620));test('12 month price',()=>assert.equal(cost(demo[1],12),540));test('long horizon ranks fiber for everyday',()=>assert.equal(rank(demo,24,'balanced')[0].id,'a'));test('short horizon ranks cable',()=>assert.equal(rank(demo,12,'balanced')[0].id,'b'));test('basic household can choose wireless',()=>assert.equal(rank(demo,24,'budget')[0].id,'c'));test('unknown regular cost rejected',()=>assert.throws(()=>cost({...demo[0],regular:null},24)));test('coverage maps data and labels estimates',async()=>{const result=await lookup('123 Main St Denver CO 80201',async(url,opts)=>{assert.equal(opts.method,'POST');return {ok:true,json:async()=>({success:true,data:{providers:[{brandName:'Test ISP',technology:'Fiber',maxDownload:1000,maxUpload:500}]}})};});assert.equal(result.status,'area_estimate');assert.equal(result.providers[0].download,1000)});test('coverage error not fabricated',async()=>assert.rejects(lookup('123 Main St Denver CO 80201',async()=>({ok:false}))));
test('coverage falls back to a labeled ZIP estimate after a geocoder miss', async () => {
  const requests = [];
  const fetcher = async (url, options) => {
    const request = JSON.parse(options.body);
    requests.push(request);
    if (request.address) {
      return new Response(JSON.stringify({success: false, error: 'Could not find address. Please enter a valid US street address.'}), {status: 400});
    }
    return Response.json({success: true, data: {providers: [{brandName: 'Test ISP', technology: 'Fiber'}]}});
  };
  const address = '99999 East Colfax Avenue Unit 5, Denver, CO 80203-1234';
  const result = await lookup(address, fetcher);
  assert.deepEqual(requests, [{address}, {zip: '80203'}]);
  assert.equal(result.coverageZip, '80203');
  assert.equal(result.providers[0].name, 'Test ISP');
});

test('coverage does not fall back on rate limits or when the address has no ZIP', async () => {
  for (const [address, status] of [['123 Main St, Denver, CO 80203', 429], ['123 Main St, Denver, CO', 400]]) {
    let requests = 0;
    await assert.rejects(lookup(address, async () => {
      requests++;
      return new Response(JSON.stringify({success: false, error: 'Could not find address.'}), {status});
    }));
    assert.equal(requests, 1);
  }
});
