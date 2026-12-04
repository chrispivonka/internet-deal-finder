import {rank,demo,profiles,switchingDelta,compareSpeed} from './engine.js';
import {comparePublishedPrices, pricesChecked} from './prices.js';
const $=id=>document.getElementById(id);const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});let plans=[],mode='manual';
let nearbyProviders = [];
let priceRows = [];
let liveCatalogs = [];
let priceRequest = null;
let currentBill = null;
let retained = 0, exitFee = 0, currentDown = null, currentUp = null;
function render(){const months=Number(document.querySelector('[name=horizon]:checked').value),profile=$('profile').value;renderPublishedPrices(months);const rows=rank(plans,months,profile);$('results').replaceChildren();if(!rows.length){$('results').append(node('div','No quotes yet. Add a provider offer to calculate its total cost.','empty'));return;}rows.forEach((p,i)=>{const card=node('article',undefined,'plan'+(!i?' best':'')),left=node('div',undefined,'plan-left'),right=node('div');if(!i)left.append(node('div',(mode==='demo'?'Example: ':'')+(p.meets?'Best value among entered quotes':'Closest fit — below speed target'),'flag'));left.append(node('h3',p.name),node('p',`${p.technology} · ${p.down} Mbps down / ${p.up} Mbps up`),node('p',p.meets?'Meets selected speed targets':`Below selected targets (${profiles[profile].down}/${profiles[profile].up} Mbps)`,'small'));const rm=node('button','Remove','remove');rm.onclick=()=>{plans=plans.filter(x=>x.id!==p.id);render()};left.append(rm);right.append(node('div',money(p.total/months)+'/mo','price'),node('div',`${money(p.total)} over ${months} months`,'small'),node('div',`Intro ${money(p.intro)} · regular ${money(p.regular)} · equipment ${money(p.equipment)}/mo`,'small'));if(mode!=='demo') {const delta = savings(p.total,months);if(delta!==null) right.append(node('div',formatSavings(delta),'small')); const speed = speedNote([p.down,p.down],[p.up,p.up],'Quoted vs. current advertised');if(speed)left.append(node('p',speed,'small'));}card.append(left,right);$('results').append(card)})}
document.querySelectorAll('[name=horizon]').forEach(e=>e.onchange=render);$('profile').onchange=render;$('privacyToggle').onclick=()=>{const open=$('privacyDetails').hidden;$('privacyDetails').hidden=!open;$('privacyToggle').setAttribute('aria-expanded',String(open));};$('promoToggle').onchange=()=>{$('promoFields').hidden=!$('promoToggle').checked};$('demo').onclick=()=>{if(mode==='manual'&&plans.length&&!confirm('Replace entered quotes with fictional examples?'))return;$('compare').hidden=false;mode='demo';plans=demo.map(x=>({...x}));$('mode').textContent='FICTIONAL EXAMPLES — not real offers or address availability. Adding a real quote clears these examples.';render();$('compare').scrollIntoView({behavior:'smooth'})};
function openQuote(p){$('compare').hidden=false;$('quote').hidden=false;$('quote').reset();$('promoFields').hidden=true;if(p){$('quote').elements.name.value=p.name;const tech=[...$('quote').elements.technology.options].find(o=>o.value.toLowerCase()===p.technology.toLowerCase());if(tech)$('quote').elements.technology.value=tech.value;}$('quote').scrollIntoView({behavior:'smooth'});$('quote').elements.name.focus({preventScroll:true});}
$('showQuote').onclick=()=>openQuote();$('cancelQuote').onclick=()=>{$('quote').hidden=true};$('quote').onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));for(const k of ['down','up','intro','promoMonths','regular','equipment','setup','credit'])f[k]=Number(f[k]);if(!$('promoToggle').checked){f.intro=f.regular;f.promoMonths=0;}if(mode==='demo')plans=[];mode='manual';f.id=crypto.randomUUID();plans.push(f);$('mode').textContent='User-entered quotes — verify all costs and availability with each provider.';e.target.reset();e.target.hidden=true;render()};
function renderPublishedPrices(months) {
  const section = $('publishedPrices');
  section.hidden = !nearbyProviders.length;
  const results = $('publishedPriceResults');
  results.replaceChildren();
  priceRows = comparePublishedPrices(nearbyProviders, months, liveCatalogs);

  for (const price of priceRows) {
    const card = node('article', undefined, 'plan published-plan');
    const details = node('div', undefined, 'plan-left');
    const pricing = node('div');
    details.append(
      node('h4', price.name ? price.provider + ' · ' + price.name : price.provider),
      node('p', price.technology, 'small'),
      node('p', price.terms ?? 'Ask the provider for an address-specific price.', 'small')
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
      const speed = speedNote(price.typicalDown,price.typicalUp,'Typical vs. current advertised');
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
        const delta=savings(price.total,months);
        if(delta!==null) pricing.append(node('div',formatSavings(delta)+'; unverified offer','small'));
      }
    } else {
      pricing.append(node('div', 'No published price available here.', 'small'));
    }
    card.append(details, pricing);
    results.append(card);
  }
}

$('publishedPriceDate').textContent = 'Unrefreshed offers use the ' + pricesChecked + ' snapshot; exact address pricing is not verified.';
function savings(total, months) {return switchingDelta({bill:currentBill,retained,exitFee,total,months});}
function formatSavings(delta){return delta>=0?money(delta)+' estimated savings vs. current bill':money(-delta)+' estimated additional cost vs. current bill';}
function speedNote(down,up,label){
  const d=compareSpeed(currentDown,down),u=compareSpeed(currentUp,up);
  return [d?'download '+d+' current speed':null,u?'upload '+u+' current speed':null].filter(Boolean).length
    ?label+': '+[d?'download '+d+' current speed':null,u?'upload '+u+' current speed':null].filter(Boolean).join(' · '):'';
}
const bill = node('details');
bill.append(node('summary', 'Compare with your current plan'));
function billField(id,label,step,max,apply){
  const l=node('label',label);l.htmlFor=id;
  const input=node('input');input.id=id;input.type='number';input.min='0';input.max=String(max);input.step=step;input.inputMode='decimal';
  input.addEventListener('input',()=>{apply(input.value!==''&&input.validity.valid&&Number.isFinite(input.valueAsNumber)?input.valueAsNumber:null);render();});
  bill.append(l,input);
}
billField('currentBill','Current total monthly internet bill ($)', '0.01',10000,v=>currentBill=v);
billField('retainedFee','Monthly fees you will still pay after switching ($, optional)', '0.01',10000,v=>retained=v??0);
billField('exitFee','One-time cancellation or switching cost ($, optional)', '0.01',10000,v=>exitFee=v??0);
billField('currentDown','Current advertised download (Mbps, optional)', '1',100000,v=>currentDown=v);
billField('currentUp','Current advertised upload (Mbps, optional)', '1',100000,v=>currentUp=v);
bill.append(node('p','Assumes the current bill stays constant. Add unavoidable property fees or cancellation costs to avoid overstating savings. Prices and advertised speeds are not guaranteed; this comparison stays in your browser.','small'));
$('results').before(bill);

async function loadLivePrices() {
  if (priceRequest) return priceRequest;
  priceRequest = (async () => {
    try {
      const response = await fetch('/api/prices', {signal:AbortSignal.timeout(9000)});
      if (!response.ok) throw Error('Price refresh failed');
      const data = await response.json();
      liveCatalogs = data.status === 'refreshed' && Array.isArray(data.catalogs) ? data.catalogs : [];
    } catch {
      liveCatalogs = [];
    }
    $('publishedPriceDate').textContent = liveCatalogs.length
      ? 'Live source check available for select providers; other prices are dated snapshots. All require address confirmation.'
      : 'Live price source unavailable. Showing dated published snapshots, not current quotes.';
    render();
  })().finally(() => {priceRequest = null;});
  return priceRequest;
}
$('search').onsubmit = async e => {
  e.preventDefault();
  closeSuggestions();
  const base = $('address').value.trim();
  const unit = $('unit').value.trim();
  const address = unit
    ? base.replace(/,|$/, match => ' ' + (/^(apt|unit|suite|#)/i.test(unit) ? unit : 'Unit ' + unit) + match)
    : base;
  $('coverage').hidden = false;
  $('compare').hidden = false;
  $('searchedAddress').textContent = address;
  $('coverage').scrollIntoView({behavior: 'smooth'});
  $('providerList').replaceChildren();
  nearbyProviders = [];
  priceRows = [];
  $('priceJump').hidden = true;
  render();
  $('coverageStatus').textContent = 'Looking up nearby coverage…';
  $('searchButton').disabled = true;

  try {
    const response = await fetch('/api/coverage', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({address})
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Lookup failed');
    const summary = data.providers.length
      ? `${data.providers.length} provider / technology records in the area. Exact property availability is unverified.`
      : 'No providers returned. This does not prove that no service is available.';
    $('coverageStatus').textContent = data.coverageZip
      ? `The coverage service could not locate this street address. Showing estimates for ZIP code ${data.coverageZip}. ${summary}`
      : summary;
    nearbyProviders = data.providers;
    render();
    if (nearbyProviders.some(p => /verizon|t[ -]?mobile/i.test(p.name) && /wireless|5g|lte/i.test(p.technology))) await loadLivePrices();
    $('priceJump').hidden = !nearbyProviders.length;
    for (const provider of nearbyProviders) {
      const card = node('article', undefined, 'provider');
      card.append(
        node('h3', provider.name),
        node('p', provider.technology),
        node('p', `Reported maximum: ${provider.download ?? 'Unknown'} down / ${provider.upload ?? 'Unknown'} up (Mbps)`, 'small')
      );
      const published = priceRows.filter(row => row.provider === provider.name && row.technology === provider.technology && row.monthly != null);
      if (published.length) {
        const lowest = Math.min(...published.map(row => row.monthly));
        const link = node('a', 'Published from ' + money(lowest) + '/mo', 'provider-price');
        link.href = '#publishedPrices';
        card.append(link);
      } else {
        card.append(node('p', 'Price needs verification', 'small'));
      }
      const button = node('button', 'Add a quote', 'secondary');
      button.onclick = () => openQuote(provider);
      card.append(button);
      $('providerList').append(card);
    }
  } catch (error) {
    $('coverageStatus').textContent = error.message + ' You can still add quotes manually.';
  } finally {
    $('searchButton').disabled = false;
  }
};
render();

const themeSelect=$('theme'),root=document.documentElement,systemTheme=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(theme){root.dataset.theme=theme;themeSelect.value=theme;const dark=theme==='dark'||(theme==='system'&&systemTheme.matches);document.querySelector('meta[name="theme-color"]').content=dark?'#101715':'#faf9f6';}
applyTheme(root.dataset.theme||'system');themeSelect.addEventListener('change',()=>{applyTheme(themeSelect.value);try{localStorage.setItem('internet-theme',themeSelect.value)}catch{}});systemTheme.addEventListener('change',()=>{if(root.dataset.theme==='system')applyTheme('system')});

// Accessible, debounced address combobox. Free text always remains usable.
const addressInput=$('address'), dropdown=$('addressDropdown'), options=$('addressOptions'), addressStatus=$('addressStatus');
let timer,controller,revision=0,items=[],active=-1;
function closeSuggestions(){clearTimeout(timer);controller?.abort();revision++;items=[];active=-1;options.replaceChildren();dropdown.hidden=true;addressInput.setAttribute('aria-expanded','false');addressInput.removeAttribute('aria-activedescendant');addressStatus.textContent='';}
function highlight(i){active=i;[...options.children].forEach((el,j)=>el.setAttribute('aria-selected',String(i===j)));if(i>=0){addressInput.setAttribute('aria-activedescendant',options.children[i].id);options.children[i].scrollIntoView({block:'nearest'});}else addressInput.removeAttribute('aria-activedescendant');}
function choose(i){const item=items[i];if(!item)return;addressInput.value=item.address;closeSuggestions();$('unitWrap').hidden=false;$('unit').focus();}
function showSuggestions(data){items=data;options.replaceChildren();active=-1;for(const [i,item] of items.entries()){const li=node('li',undefined,'address-option');li.id='address-option-'+i;li.setAttribute('role','option');li.setAttribute('aria-selected','false');const marker=node('span','⌖','suggest-pin');marker.setAttribute('aria-hidden','true');const content=node('span',undefined,'suggest-text');content.append(node('strong',item.street),node('small',item.locality));li.append(marker,content);li.addEventListener('pointerdown',e=>e.preventDefault());li.addEventListener('click',()=>choose(i));options.append(li);}dropdown.hidden=!items.length;addressInput.setAttribute('aria-expanded',String(!!items.length));addressStatus.textContent=items.length?`${items.length} address suggestions. Choose one or keep typing.`:'No matching addresses. Enter your full address manually.';}
addressInput.addEventListener('input',()=>{closeSuggestions();const query=addressInput.value.trim();if(query.length<5||query.length>180)return;const token=revision;timer=setTimeout(async()=>{controller=new AbortController();addressStatus.textContent='Finding addresses…';try{const response=await fetch('/api/suggest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:controller.signal});if(!response.ok)throw Error('Unavailable');const data=await response.json();if(token===revision)showSuggestions(data.suggestions||[]);}catch(e){if(token===revision&&e.name!=='AbortError')addressStatus.textContent='Suggestions unavailable. You can still enter your full address.';}},400);});
addressInput.addEventListener('keydown',e=>{if(e.key==='Escape'){closeSuggestions();return;}if(!items.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();highlight(e.key==='ArrowDown'?(active+1)%items.length:(active<=0?items.length-1:active-1));}else if(e.key==='Enter'&&active>=0){e.preventDefault();choose(active);}else if(e.key==='Tab'){closeSuggestions();}});
addressInput.addEventListener('blur',()=>closeSuggestions());

if(document.documentElement.dataset.static==='true'){$('staticQuote').onclick=()=>openQuote();}
