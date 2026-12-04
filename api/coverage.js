import {guardCoverage,parseBody} from '../lib/request-guard.js';
export async function lookup(address, fetcher=fetch) {
  if(typeof address!=='string'||address.trim().length<12||address.length>300||! /\d/.test(address)) throw Object.assign(new Error('Enter a full US street address, city, state and ZIP.'),{status:400});
  address = address.trim();
  const requestCoverage = criteria => fetcher('https://www.internetproviders.ai/api/availability/', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Accept: 'application/json'},
    body: JSON.stringify(criteria),
    signal: AbortSignal.timeout(12000)
  });
  const zip = address.match(/\b(\d{5})(?:-\d{4})?$/)?.[1];
  let response = await requestCoverage({address});
  let coverageZip;
  if (response.status === 400 && zip) {
    const miss = await response.json().catch(() => null);
    if (typeof miss?.error === 'string' && miss.error.startsWith('Could not find address.')) {
      response = await requestCoverage({zip});
      coverageZip = zip;
    }
  }
  if (!response.ok) throw new Error('Coverage service unavailable or address not recognized. Try again or use the FCC map.');
  const j=await response.json(); if(!j.success||!Array.isArray(j.data?.providers)) throw new Error('Coverage service returned no usable data.');
  const providers=j.data.providers.map(p=>({name:String(p.brandName||'Unknown provider'),technology:String(p.technology||'Unknown'),download:Number.isFinite(p.maxDownload)?p.maxDownload:null,upload:Number.isFinite(p.maxUpload)?p.maxUpload:null}));
  return {
    status: 'area_estimate',
    source: 'InternetProviders.ai / FCC data (CC BY 4.0)',
    providers,
    ...(coverageZip && {coverageZip})
  };
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'POST only'});}
  try{const body=parseBody(req.body);return res.status(200).json(await guardCoverage(()=>lookup(body.address)));}catch(e){if(e.retryAfter)res.setHeader('Retry-After',String(e.retryAfter));return res.status(e.status||502).json({error:e.status?e.message:'Coverage lookup failed. Try again or use the FCC map.'});}
}
