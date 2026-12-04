// Per-process, bounded admission control. No addresses or IPs are retained.
// A distributed WAF limit is still needed for serverless scale-out.
export function createGuard({limit=30,concurrency=4,windowMs=60000,clock=Date.now}={}) {
  let started=0, active=0, windowStart=clock();
  return async function guarded(task) {
    const now=clock();
    if(now-windowStart>=windowMs){windowStart=now;started=0;}
    if(active>=concurrency||started>=limit){
      const error=new Error('Too many requests. Please try again shortly.');
      error.status=429;
      error.retryAfter=active>=concurrency?5:Math.max(1,Math.ceil((windowMs-(now-windowStart))/1000));
      throw error;
    }
    started++;active++;
    try{return await task();}finally{active--;}
  };
}
export const guardCoverage=createGuard({limit:60,concurrency:6});
export const guardSuggest=createGuard({limit:180,concurrency:8});
export function parseBody(body){
  if(typeof body==='string'){
    if(Buffer.byteLength(body)>2048)throw Object.assign(Error('Request too large'),{status:413});
    try{body=JSON.parse(body);}catch{throw Object.assign(Error('Invalid JSON'),{status:400});}
  }
  if(!body||typeof body!=='object'||Array.isArray(body))throw Object.assign(Error('Invalid JSON object'),{status:400});
  if(Buffer.byteLength(JSON.stringify(body))>2048)throw Object.assign(Error('Request too large'),{status:413});
  return body;
}
