// Public national offers only. Never send a user's address to pricing sources.
const SOURCE = 'https://www.verizon.com/home/internet/';
const NAMES = ['5G Home', '5G Home Plus', '5G Home Ultimate'];
const MAX_BYTES = 4 * 1024 * 1024;
const TTL = 6 * 60 * 60 * 1000;
const RETRY = 15 * 60 * 1000;

function plain(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&(?:ndash|mdash|#8211|#8212);/gi, '–')
    .replace(/&(?:amp);/gi, '&').replace(/\s+/g, ' ').trim();
}

export function parseVerizon(html, now = new Date()) {
  const text = plain(html);
  // Only the plan comparison table is eligible; ignore hero banners and bundle prices.
  if (!/prices shown include a \$10 auto\s*pay discount/i.test(text)) {
    throw new Error('AutoPay context changed');
  }
  const records = new Map();
  for (const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)) {
    const cells = [...match[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]\s*>/gi)].map(m => plain(m[1]));
    if (cells.length < 3 || !NAMES.includes(cells[0])) continue;
    const price = cells[2].match(/^\$(\d{2,3}(?:\.\d{2})?)\s*\/\s*mo\b/i);
    if (!price || !/download/i.test(cells[1]) || !/upload/i.test(cells[1])) {
      throw new Error('Unexpected plan row');
    }
    const monthly = Number(price[1]);
    if (monthly < 20 || monthly > 200 || records.has(cells[0])) throw new Error('Ambiguous plan price');
    records.set(cells[0], {
      name: cells[0], monthly, starting: true,
      terms: 'Published rate includes $10 AutoPay discount; mobile bundles may cost less. Verify eligibility and all charges.',
      speedDisclosure: cells[1].slice(0, 160),
      policy: {
        data: /include unlimited data with no overage fees/i.test(text) ? 'Unlimited data; no overage fees disclosed.' : null,
        contract: /month.to.month with no annual contract/i.test(text) ? 'No annual contract disclosed.' : null,
        congestion: 'Cellular speeds vary; no guaranteed minimum established.',
        priceGuarantee: /price guarantee protects your monthly base rate/i.test(text) ? 'Base-rate guarantee advertised; duration and exclusions require plan confirmation.' : null
      }
    });
  }
  if (records.size !== NAMES.length) throw new Error('Incomplete plan table');
  return {
    provider: 'verizon', technology: 'wireless', source: SOURCE,
    checkedAt: now.toISOString(), plans: NAMES.map(name => records.get(name))
  };
}


const TMOBILE_SOURCE = 'https://www.t-mobile.com/home-internet/plans';
export function parseTMobile(html, now = new Date()) {
  const text = plain(html).replace(/[\u2010-\u2015]/g, '-');
  const plans = [];
  for (const [label,name] of [['Rely','Rely'],['Amplified','Amplified'],['All[ -]In','All-In']]) {
    const pattern = new RegExp('\\b'+label+' Home Internet\\s*[-:]?\\s*Monthly Price\\s*\\$(\\d+(?:\\.\\d{2})?)([\\s\\S]{0,2500}?)Unique plan identifier:\\s*([A-Z0-9]+)','gi');
    const records = [];
    for (const m of text.matchAll(pattern)) {
      const body = m[2];
      const base = Number(m[1]);
      const exact = body.match(/Monthly Price\s*[-:]?\s*1 line\s*\$(\d+(?:\.\d{2})?)/i);
      const fee = body.match(/Regulatory programs\s*\/\s*Telco recovery fee\s*\$(\d+(?:\.\d{2})?)/i);
      const setup = body.match(/Device connection charge\s*\$(\d+(?:\.\d{2})?)/i);
      const down = body.match(/Typical Download Speed\s*(\d+)\s*-\s*(\d+)\s*Mbps/i);
      const up = body.match(/Typical Upload Speed\s*(\d+)\s*-\s*(\d+)\s*Mbps/i);
      const latency = body.match(/Typical Latency\s*(\d+)\s*-\s*(\d+)\s*ms/i);
      if (!exact || Number(exact[1])!==base || base<20 || base>200 || !fee || !setup || !down || !up || !latency ||
          !/not an introductory rate/i.test(body) || !/does not include autopay or other discounts/i.test(body) ||
          Number(fee[1])>30 || Number(setup[1])>200 ||
          [down,up,latency].some(r=>Number(r[1])<=0 || Number(r[2])<Number(r[1]))) throw Error('Unrecognized label details');
      records.push({name,monthly:base,recurringFee:Number(fee[1]),setup:Number(setup[1]),
        typicalDown:[Number(down[1]),Number(down[2])],typicalUp:[Number(up[1]),Number(up[2])],latency:[Number(latency[1]),Number(latency[2])],
        labelId:m[3],terms:'Undiscounted broadband-label rate. Includes listed provider recurring and connection fees in estimates; taxes and regional charges excluded.',
        policy:{
          data:/Data Included with Monthly Price\s*Unlimited/i.test(body)&&/Charges for Additional Data Usage\s*\$0\b/i.test(body)?'Unlimited data; no additional usage charge listed.':null,
          contract:/does not require a yearly contract/i.test(body)&&/Early termination fee\s*\$0\b/i.test(body)?'No annual contract or early termination charge listed.':null,
          congestion:'Fixed wireless speeds vary with location and network conditions.',
          priceGuarantee:null,
          networkManagement:'https://www.t-mobile.com/responsibility/consumer-info/policies/internet-service'
        }});
    }
    if (!records.length || records.some(r=>JSON.stringify(r)!==JSON.stringify(records[0]))) throw Error('Missing or conflicting broadband label');
    plans.push(records[0]);
  }
  return {provider:'t mobile',technology:'wireless',source:TMOBILE_SOURCE,checkedAt:now.toISOString(),plans};
}

async function readBounded(response) {
  if (!response.body || Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('Invalid response size');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, html = '';
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw new Error('Response exceeds limit');
      html += decoder.decode(value, {stream: true});
    }
    return html + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Per-instance cache, not a distributed rate limiter. Concurrent requests share one fetch.
export function createPriceService({fetcher = fetch, clock = Date.now, source = SOURCE, parser = parseVerizon} = {}) {
  let value = null, expires = 0, pending = null;
  return async function refresh() {
    if (clock() < expires && value) return value;
    if (pending) return pending;
    pending = (async () => {
      try {
        const response = await fetcher(source, {
          headers: {Accept: 'text/html', 'User-Agent': 'InternetDealFinder/0.4 (public plan comparison)'},
          redirect: 'error', signal: AbortSignal.timeout(7000)
        });
        if (!response.ok || !/text\/html/i.test(response.headers.get('content-type') || '')) throw new Error('Unavailable source');
        const catalog = parser(await readBounded(response), new Date(clock()));
        value = {status: 'refreshed', catalogs: [catalog]};
        expires = clock() + TTL;
      } catch {
        value = {status: 'source_unavailable', catalogs: []};
        expires = clock() + RETRY;
      }
      return value;
    })().finally(() => { pending = null; });
    return pending;
  };
}

const refreshVerizon = createPriceService();
const refreshTMobile = createPriceService({source:TMOBILE_SOURCE,parser:parseTMobile});
export async function refreshPrices() {
  const results = await Promise.all([refreshVerizon(),refreshTMobile()]);
  const catalogs = results.flatMap(r=>r.catalogs);
  return {status:catalogs.length?'refreshed':'source_unavailable',catalogs,partial:catalogs.length===1};
}
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({error: 'GET only'});
  }
  const result = await refreshPrices();
  res.setHeader('Cache-Control', result.status === 'refreshed' && !result.partial
    ? 'public, max-age=300, s-maxage=21600' : 'public, max-age=60, s-maxage=900');
  return res.status(200).json(result);
}
