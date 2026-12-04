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
export function createPriceService({fetcher = fetch, clock = Date.now} = {}) {
  let value = null, expires = 0, pending = null;
  return async function refresh() {
    if (clock() < expires && value) return value;
    if (pending) return pending;
    pending = (async () => {
      try {
        const response = await fetcher(SOURCE, {
          headers: {Accept: 'text/html', 'User-Agent': 'InternetDealFinder/0.4 (public plan comparison)'},
          redirect: 'error', signal: AbortSignal.timeout(7000)
        });
        if (!response.ok || !/text\/html/i.test(response.headers.get('content-type') || '')) throw new Error('Unavailable source');
        const catalog = parseVerizon(await readBounded(response), new Date(clock()));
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

export const refreshPrices = createPriceService();
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({error: 'GET only'});
  }
  const result = await refreshPrices();
  res.setHeader('Cache-Control', result.status === 'refreshed'
    ? 'public, max-age=300, s-maxage=21600' : 'public, max-age=60, s-maxage=900');
  return res.status(200).json(result);
}
