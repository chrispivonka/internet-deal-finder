export const pricesChecked = 'December 3, 2026';

// Published residential offers. A missing price is never treated as free.
const catalogs = [
  {
    names: ['xfinity', 'comcast'],
    technology: 'cable',
    source: 'https://www.xfinity.com/learn/internet-service',
    plans: [
      {name: '300 Mbps', monthly: 45, terms: 'Advertised five-year rate. Wi-Fi equipment included.'},
      {name: '500 Mbps', monthly: 60, terms: 'Advertised five-year rate. Wi-Fi equipment included.'},
      {name: 'Gig WiFi', monthly: 70, terms: 'Advertised five-year rate. Wi-Fi equipment included.'}
    ]
  },
  {
    names: ['quantum fiber'],
    technology: 'fiber',
    source: 'https://www.quantumfiber.com/',
    plans: [{name: 'Up to 1 Gig', monthly: 50, starting: true, terms: 'New customers with eligible AutoPay and paperless billing. Confirm the rate after any promotion.'}]
  },
  {
    names: ['verizon', 'verizon 5g home', 'verizon 5g home internet'],
    technology: 'wireless',
    source: 'https://www.verizon.com/home/internet/5g/',
    plans: [
      {name: '5G Home', monthly: 60, terms: 'Published rate includes AutoPay; confirm discounts and current terms.'},
      {name: '5G Home Plus', monthly: 70, terms: 'Published rate includes AutoPay; confirm discounts and current terms.'},
      {name: '5G Home Ultimate', monthly: 85, terms: 'Published rate includes AutoPay; confirm discounts and current terms.'}
    ]
  },
  {
    names: ['t mobile', 't mobile home internet', 't mobile 5g home internet'],
    technology: 'wireless',
    source: 'https://www.t-mobile.com/home-internet/plans',
    plans: [
      {name: 'Rely', monthly: 50, setup: 35, terms: 'Standalone AutoPay rate. Includes the published $35 connection fee in the estimate.'},
      {name: 'Amplified', monthly: 60, setup: 35, terms: 'Standalone AutoPay rate. Includes the published $35 connection fee in the estimate.'},
      {name: 'All-In', monthly: 70, setup: 35, terms: 'Standalone AutoPay rate. Includes the published $35 connection fee in the estimate.'}
    ]
  },
  {
    names: ['at t', 'at t internet', 'at t internet air', 'at t mobility'],
    technology: 'wireless',
    source: 'https://www.att.com/internet/internet-air/',
    plans: [{name: 'Internet Air', monthly: 55, terms: 'Requires eligible AutoPay and paperless billing.'}]
  },
  {
    names: ['viasat', 'viasat inc'],
    technology: 'satellite',
    source: 'https://www.viasat.com/satellite-internet/plans/',
    plans: [
      {name: 'Essentials', monthly: 39.99, promoMonths: 12, regular: 69.99, equipment: 15, from: true, terms: 'New-customer starting rates. Includes the published $15/mo equipment lease in the estimate.'}
    ]
  },
  {
    names: ['hughesnet', 'hughes network systems'],
    technology: 'satellite',
    source: 'https://www.hughesnet.com/home-satellite-internet-plans',
    plans: [{name: 'Advertised starting offer', monthly: 39.99, promoMonths: 12, starting: true, terms: 'Advertised for the first 12 months. Confirm the plan, standard rate, equipment and contract.'}]
  },
  {
    names: ['starlink', 'spacex', 'space exploration technologies'],
    technology: 'satellite',
    source: 'https://www.starlink.com/residential',
    plans: []
  },
  {
    names: ['centurylink', 'century link'],
    technology: 'dsl',
    source: 'https://www.centurylink.com/internet/dsl-internet-service.html',
    plans: []
  }
];

function normalize(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function connection(value) {
  const technology = normalize(value);
  if (/\b(5g|lte|wireless)\b/.test(technology)) return 'wireless';
  if (/\bsatellite\b/.test(technology)) return 'satellite';
  if (/\bcable\b/.test(technology)) return 'cable';
  if (/\bfib(er|re)\b/.test(technology)) return 'fiber';
  if (/\b(dsl|copper)\b/.test(technology)) return 'dsl';
  return technology;
}

function estimate(plan, months) {
  if (plan.starting || plan.monthly == null) return null;
  const introductoryMonths = Math.min(plan.promoMonths ?? 0, months);
  const standardMonths = months - introductoryMonths;
  const standardRate = plan.promoMonths ? plan.regular : plan.monthly;
  if (standardMonths && standardRate == null) return null;
  return Math.round((introductoryMonths * plan.monthly + standardMonths * (standardRate ?? 0) +
    months * ((plan.equipment ?? 0) + (plan.recurringFee ?? 0)) + (plan.setup ?? 0)) * 100) / 100;
}

function localDate() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function comparePublishedPrices(providers, months, liveCatalogs = [], asOf = localDate()) {
  const seen = new Set();
  const rows = [];

  for (const {name: provider, technology} of providers) {
    const brand = normalize(provider);
    const type = connection(technology);
    const catalog = catalogs.find(entry => entry.names.includes(brand) && entry.technology === type);
    const key = `${catalog?.names[0] ?? brand}:${type}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const live = liveCatalogs.find(entry => entry.provider === catalog?.names[0] && entry.technology === type && entry.plans?.length);
    const selected = live ?? catalog;
    const plans = selected?.plans.length ? selected.plans : [{}];
    for (const plan of plans) {
      const expired = Boolean(plan.expiresOn && plan.expiresOn < asOf);
      rows.push({
        ...plan,
        provider,
        technology,
        source: selected?.source,
        checkedAt: live?.checkedAt ?? null,
        priceStatus: live ? 'refreshed' : 'snapshot',
        expired,
        monthly: expired ? null : plan.monthly,
        total: expired ? null : estimate(plan, months)
      });
    }
  }

  return rows.sort((a, b) =>
    (a.total ?? Infinity) - (b.total ?? Infinity) ||
    (a.monthly ?? Infinity) - (b.monthly ?? Infinity) ||
    a.provider.localeCompare(b.provider)
  );
}

export function createPublishedPriceCard(price, months, node, money, {speedNote, savings, formatSavings} = {}) {
  const card = node('article', undefined, 'plan published-plan');
  const details = node('div', undefined, 'plan-left');
  const pricing = node('div');
  details.append(
    node('h4', price.name ? price.provider + ' · ' + price.name : price.provider),
    node('p', price.technology, 'small'),
    node('p', (!price.expired && price.terms) || 'Ask the provider for an address-specific price.', 'small')
  );
  if (price.source) {
    const source = node('a', 'Check with provider');
    source.href = price.source;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    details.append(source);
  }
  pricing.append(node('div', 'Needs address verification', 'flag'));
  if (price.monthly != null) {
    const date = price.checkedAt ? new Date(price.checkedAt).toLocaleDateString('en-US', {timeZone:'UTC'}) : pricesChecked;
    pricing.append(node('div', (price.priceStatus === 'refreshed' ? 'Source checked ' : 'Snapshot from ') + date, 'small'));
  }
  if (price.speedDisclosure) details.append(node('p', 'Provider speed range: ' + price.speedDisclosure, 'small'));
  if(price.typicalDown && price.typicalUp) {
    details.append(node('p', 'Typical download '+price.typicalDown.join('–')+' Mbps · upload '+price.typicalUp.join('–')+' Mbps · latency '+price.latency.join('–')+' ms','small'));
    const speed = speedNote?.(price.typicalDown,price.typicalUp,'Typical vs. current advertised');
    if(speed) details.append(node('p',speed+'; not a measured speed comparison.','small'));
  }
  if(price.labelId) details.append(node('p','Broadband label ID: '+price.labelId,'small'));
  {
    const disclosure = node('details');
    disclosure.append(node('summary', 'Plan terms and limitations'));
    for (const [name, label] of Object.entries({data:'Data allowance',contract:'Contract',congestion:'Speed and congestion',priceGuarantee:'Price guarantee'})) {
      disclosure.append(node('p', label + ': ' + (price.policy?.[name] || 'Not verified'), 'small'));
    }
    if(price.policy?.networkManagement){const policyLink=node('a','Network management policy');policyLink.href=price.policy.networkManagement;policyLink.target='_blank';policyLink.rel='noopener noreferrer';disclosure.append(policyLink);}
    details.append(disclosure);
  }
  if (price.monthly != null) {
    pricing.append(node('div', (price.starting || price.from ? 'From ' : '') + money(price.monthly) + '/mo', 'price'));
    if (price.recurringFee != null || price.setup != null || price.equipment != null) {
      const charges = [];
      if(price.recurringFee != null) charges.push(money(price.recurringFee)+'/mo provider fees');
      if(price.equipment != null) charges.push(money(price.equipment)+'/mo equipment');
      if(price.setup != null) charges.push(money(price.setup)+' setup');
      pricing.append(node('div',charges.join(' · '),'small'));
    }
    if (price.promoMonths) {
      const regular = price.regular == null ? 'confirm the rate after that' : money(price.regular) + '/mo afterward';
      pricing.append(node('div', 'First ' + price.promoMonths + ' months, ' + regular, 'small'));
    }
    if (price.total != null) {
      pricing.append(node('div', (price.from ? 'From ' : '') + money(price.total) + ' over ' + months + ' months in known charges', 'small'));
      const delta = savings?.(price.total, months);
      if (delta != null) pricing.append(node('div',formatSavings(delta)+'; unverified offer','small'));
    }
  } else {
    const status = price.expired
      ? 'This promotion has ended. Confirm the current price with the provider.'
      : 'No published price available here.';
    pricing.append(node('div', status, 'small'));
  }
  card.append(details, pricing);
  return card;
}
