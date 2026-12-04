export const profiles={balanced:{down:300,up:20},budget:{down:100,up:10},remote:{down:200,up:50},gaming:{down:100,up:20},household:{down:500,up:50}};
export function cost(p,months){if(![12,24,36].includes(months))throw Error('Invalid horizon');const keys=['intro','promoMonths','regular','equipment','setup','credit','down','up'];if(keys.some(k=>typeof p[k]!=='number'||!Number.isFinite(p[k])||p[k]<0)||!Number.isInteger(p.promoMonths))throw Error('Invalid quote');const promo=Math.min(months,p.promoMonths);return Math.max(0,promo*p.intro+(months-promo)*p.regular+months*p.equipment+p.setup-p.credit);}
export function rank(plans,months,profile='balanced') {const target=profiles[profile]||profiles.balanced;return plans.map(p=>({...p,total:cost(p,months),meets:p.down>=target.down&&p.up>=target.up})).sort((a,b)=>{if(a.meets!==b.meets)return Number(b.meets)-Number(a.meets);if(!a.meets){const fit=p=>Math.min(p.down/target.down,1)*.6+Math.min(p.up/target.up,1)*.4;const d=fit(b)-fit(a);if(d)return d;}return a.total-b.total||b.up-a.up||b.down-a.down;});}
export const demo=[{id:'a',name:'Example Fiber',technology:'Fiber',down:500,up:500,intro:55,promoMonths:24,regular:55,equipment:0,setup:0,credit:0},{id:'b',name:'Example Cable',technology:'Cable',down:500,up:20,intro:35,promoMonths:12,regular:80,equipment:10,setup:0,credit:0},{id:'c',name:'Example Wireless',technology:'Fixed wireless',down:200,up:15,intro:45,promoMonths:36,regular:45,equipment:0,setup:0,credit:0}];

 // All values are known charges, not a prediction of future rate changes.
export function switchingDelta({bill,retained=0,exitFee=0,total,months}) {
  if (![12,24,36].includes(months) || [bill,retained,exitFee,total].some(v=>!Number.isFinite(v)||v<0) || retained>bill) return null;
  return Math.round((bill*months - (total + retained*months + exitFee))*100)/100;
}
export function compareSpeed(current, range) {
  if (!Number.isFinite(current)||current<=0||!Array.isArray(range)||range.length!==2 ||
      range.some(v=>!Number.isFinite(v)||v<0)||range[0]>range[1]) return null;
  return range[1]<current?'below':range[0]>current?'above':'overlaps';
}
