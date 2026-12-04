import {guardSuggest,parseBody} from '../lib/request-guard.js';
// Small-scale prototype adapter. Photon public instance has no production SLA.
export async function suggest(query, fetcher=fetch) {
  if(typeof query!=='string'||query.trim().length<5||query.length>180) throw Object.assign(new Error('Enter at least five characters.'),{status:400});
  const url=new URL('https://photon.komoot.io/api/');
  url.search=new URLSearchParams({q:query.trim(),countrycode:'US',limit:'8',lang:'en'});
  const r=await fetcher(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(6000)});
  if(!r.ok) throw new Error('Address suggestions unavailable');
  const data=await r.json();
  if(!Array.isArray(data.features)) throw new Error('Invalid suggestion response');
  const result=[];const seen=new Set();
  for(const {properties:p={}} of data.features){
    if(String(p.countrycode).toUpperCase()!=='US'||!p.housenumber||!p.street||!p.state||!(p.city||p.town||p.village||p.municipality))continue;
    const street=`${p.housenumber} ${p.street}`, locality=[p.city||p.town||p.village||p.municipality,[p.state,p.postcode].filter(Boolean).join(' ')].join(', '), address=`${street}, ${locality}`;
    if(seen.has(address.toLowerCase()))continue;seen.add(address.toLowerCase());result.push({street,locality,address});if(result.length===5)break;
  }
  return {suggestions:result};
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'POST only'});}
  try{const body=parseBody(req.body);return res.status(200).json(await guardSuggest(()=>suggest(body.query)));}catch(e){if(e.retryAfter)res.setHeader('Retry-After',String(e.retryAfter));return res.status(e.status||502).json({error:e.status?e.message:'Suggestions unavailable. Enter the full address manually.'});}
}
