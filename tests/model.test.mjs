import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {bounds, csv, notation, parameters, selectView, signed, summary, yearSites, derivedSummer, squareMetre, winterPairs} from '../web/model.mjs';

function load(path) {
  return JSON.parse(readFileSync(new URL('../web/'+path,import.meta.url)));
}
const data = load('editions/2026-02-10.json');
const config = load('config.json');
const site = id => data.sites.find(s=>s.id===id);
const view = selection => selectView(data,selection,config.start.site);

test('The 2026-02-10 edition reconciles all annual balances and blank records',()=>{
  assert.equal(data.canadianRows,767);
  assert.equal(data.blankAnnual,56);
  assert.equal(data.sites.length,52);
  assert.equal(data.sites.flatMap(s=>Object.keys(s.records)).length,711);
  assert.deepEqual(bounds(data.sites),[1959,2025]);
  assert.equal(yearSites(data,2025).length,10);
  assert.equal(yearSites(data,2025).filter(s=>notation(s.records[2025])==='Preliminary').length,7);
});

test('Peyto Glacier reproduces annual gains, dates, lows and mean',()=>{
  const v = view({site:'57'});
  assert.deepEqual(summary(site('57'),v.years),{
    count:60,gains:8,losses:52,zeros:0,mean:-.8088,lastGain:2000,minimum:2023,provisional:1
  });
  assert.equal(signed(site('57').records[2000].annual_balance),'+0.810');
  assert.equal(signed(site('57').records[2023].annual_balance),'−2.760');
  assert.equal(site('57').records[2025].annual_balance,-1.91);
});

test('Pair means use common years, preserving a gap and non-overlapping ends',()=>{
  const v = view({site:'57',compare:'41',year:2014});
  assert.equal(v.years.length,61);
  assert.equal(v.shared.length,59);
  assert.deepEqual(v.years.filter(y=>!v.shared.includes(y)),[1965,2014]);
  assert.equal(v.year,2014);
  assert.equal(signed(summary(v.sites[0],v.shared).mean),'−0.795');
  assert.equal(signed(summary(v.sites[1],v.shared).mean),'−1.024');
  assert.equal(signed(v.sites[1].records[2023].annual_balance),'−3.721');
  const s = view({site:'57',compare:'41',from:2014,to:2014});
  assert.deepEqual(s.shared,[]);
  assert.equal(summary(s.sites[0],s.shared).mean,null);
  assert.equal(signed(null),'—');
});

test('Zero is a reported value and site ID zero is a valid key',()=>{
  const v = view({site:'0',compare:'66',from:1988,to:1988});
  assert.equal(v.sites[0].name,'White Glacier');
  assert.deepEqual(v.shared,[1988]);
  assert.equal(summary(v.sites[1],v.shared).zeros,1);
  assert.equal(signed(v.sites[1].records[1988].annual_balance),'0.000');
});

test('Do not confuse a citation or estimated dates with a provisional balance',()=>{
  assert.equal(notation(site('4570').records[1977]),'');
  assert.equal(notation(site('0').records[2014]),'');
  assert.equal(notation(site('57').records[2023]),'Estimated');
  assert.equal(notation(site('16').records[2020]),'Estimated');
  assert.equal(notation(site('57').records[2025]),'Preliminary');
  assert.equal(notation(site('41').records[2016]),'Preliminary');
  assert.equal(notation(site('0').records[2022]),'Preliminary');
  assert.equal(notation(site('3690').records[2024]),'Preliminary');
  assert.equal(notation(undefined),'');
});

test('View address preserves paired site IDs, window, focus and edition',()=>{
  const v = view({site:'0',compare:'41',from:'1978',to:'2020',year:'1980'});
  const params = Object.fromEntries(new URLSearchParams(parameters(v,data.date)));
  assert.equal(params.edition,data.date);
  assert.deepEqual(view(params),v);
  const malformed = view({site:'bogus',compare:'57',from:'-90',to:'9999999',year:'<svg>'});
  assert.equal(malformed.sites.length,1);
  assert.equal(malformed.year,2025);
  assert.equal(malformed.from,1966);
});

test('CSV exposes missing cells and the matching rule with literal-safe text',()=>{
  const v = view({site:'41',compare:'57',year:2014,from:2014,to:2014});
  const lines = csv(v,data).trim().split('\r\n');
  assert.equal(lines.length,3);
  assert.match(lines[1],/^"41","Place Glacier",2014,,,,,"no"/);
  assert.match(lines[2],/"no"/);
  assert.ok(lines[2].includes(data.citation));
  const s = {id:'x',name:'=bad()',records:{1999:{annual_balance:-1,remarks:'@alert("hi")'}}};
  const safe = csv(selectView({sites:[s]},{site:'x'}),data);
  assert.ok(safe.includes("'=bad()"));
  assert.ok(safe.includes("'@alert("));
  assert.ok(safe.includes('1999,-1,'));
});

test('An added site and preset can extend coverage with an older edition still readable',()=>{
  const extra = {id:'98500',name:'Fixture',records:{1930:{annual_balance:2.3}}};
  const modified = {...data,sites:[...data.sites, extra]};
  const preset = {site:'98500',year:1930};
  const fresh = selectView(modified,preset,config.start.site);
  assert.deepEqual(fresh.years,[1930]);
  assert.equal(fresh.high,3);
  assert.equal(view(preset).sites[0].id,'57');
  assert.equal(yearSites(modified,1930)[0].id,'98500');
  assert.deepEqual(yearSites(data,1930),[]);
});

test('One square metre preserves a true zero, omitted seasons and non-additive annual reports',()=>{
  assert.deepEqual(squareMetre(site('57').records[2023]),
    {winter:940,summer:-3700,annual:-2760,reconciled:true});
  assert.deepEqual(squareMetre(site('57').records[2022]),
    {winter:1236,summer:-2082,annual:-848,reconciled:false});
  assert.deepEqual(squareMetre(site('57').records[2000]),
    {winter:null,summer:null,annual:810,reconciled:null});
  assert.equal(squareMetre(site('66').records[1988]).annual,0);
  assert.equal(squareMetre(site('41').records[2014]).annual,null);
  const all = data.sites.flatMap(s=>Object.values(s.records).map(squareMetre));
  assert.equal(all.filter(a=>a.reconciled===true).length,341);
  assert.equal(all.filter(a=>a.reconciled===false).length,84);
  assert.equal(all.filter(a=>a.reconciled===null).length,286);
});

test('Same-site winter comparisons reproduce both published Peyto records and flags',()=>{
  const pairs = winterPairs(data.sites);
  assert.equal(pairs.length,64);
  assert.equal(new Set(pairs.map(p=>p.site.id)).size,7);
  assert.equal(new Set(pairs.map(p=>p.key)).size,pairs.length);
  assert.equal(pairs.filter(p=>p.earlier.annual*p.later.annual<0).length,28);
  for (const {earlier,later} of pairs) {
    assert.ok(earlier.year < later.year);
    assert.ok(earlier.winter > 0 && earlier.winter === later.winter);
    assert.ok(earlier.summer < 0 && later.summer < 0 && earlier.summer !== later.summer);
    assert.ok(earlier.reconciled && later.reconciled);
  }
  const {earlier, later} = pairs.find(p=>p.key===[config.winterPair.site,...config.winterPair.years].join('-'));
  assert.deepEqual([earlier.winter,earlier.summer,earlier.annual],[1240,-1090,150]);
  assert.deepEqual([later.winter,later.summer,later.annual],[1240,-1800,-560]);
  assert.equal(derivedSummer(site('57').records[1966]),true);
  assert.equal(derivedSummer(site('57').records[1982]),true);
  assert.equal(derivedSummer(site('57').records[2023]),false);
});

test('New sites, omitted seasons and differing annual totals cannot fabricate a valid pair',()=>{
  const row = (summer,annual) => ({winter_balance:0.2,summer_balance:summer,annual_balance:annual});
  const extra = {id:'0',records:{
    1980:row(-0.2,0),1981:row(-0.15,0.05),1982:row(-0.1,-0.2),
    1983:row(undefined,0.1),1984:row(0.1,0.3),1985:row(0,0.2)
  }};
  const other = {id:'999',records:{2000:row(-0.3,-0.1)}};
  assert.deepEqual(winterPairs([extra,other]).map(p=>p.key),['0-1980-1981']);
  assert.deepEqual(winterPairs([other]),[]);
});
