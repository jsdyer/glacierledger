// Keep the year grid separate from the set of comparable, reported annual balances.
export const yearsOf = site => Object.keys(site.records).map(Number).sort((a, b) => a - b);
export const preliminary = r => /(?:^|\[flag\]\s*)(?:annual_balance:\s*)?preliminary\b/i.test(r?.remarks ?? '');
export const notation = r => preliminary(r) ? 'Preliminary' :
  /(?:net balance was estimated|balances for the hydrological years [0-9/ ]+and [0-9/ ]+were estimated using|annual balance was calculated using linear regression)/i.test(r?.remarks ?? '') ? 'Estimated' :
  /\[flag\]/i.test(r?.remarks ?? '') ? 'See source flag' : '';
export function yearSites(data, year) {
  return data.sites.filter(s => s.records[year]);
}

export const signed = value => value == null ? '—' :
  (value < 0 ? '−' : value > 0 ? '+' : '') + Math.abs(value).toFixed(3);

export function bounds(sites) {
  const years = sites.flatMap(yearsOf);
  return [Math.min(...years), Math.max(...years)];
}
export function range(first, last) {
  return Array.from({length: last - first + 1}, (_, index) => first + index);
}

export function selectView(data, input, defaultSite) {
  const find = id => data.sites.find(s => s.id === id);
  const a = find(input.site) ?? find(defaultSite) ?? data.sites[0];
  const b = find(input.compare);
  const sites = b && b !== a ? [a, b] : [a];
  const [start, end] = bounds(sites);
  const within = (y, lo, hi, or) =>
    /^\d{4}$/.test(String(y)) && +y >= lo && +y <= hi ? +y : or;
  const from = within(input.from, start, end, start);
  const to = within(input.to, from, end, end);
  const year = within(input.year, from, to, to);
  const years = range(from, to);
  const shared = years.filter(y => sites.every(s => s.records[y]));
  const readings = sites.flatMap(s => years.map(y => s.records[y]?.annual_balance ?? 0));
  const low = Math.min(-1, Math.floor(Math.min(...readings)));
  const high = Math.max(1, Math.ceil(Math.max(...readings)));
  return {sites, start, end, years, shared, from, to, year, low, high};
}

export function summary(site, years) {
  const reports = years.filter(y => site.records[y]);
  const balance = y => site.records[y].annual_balance;
  const gains = reports.filter(y => balance(y) > 0);
  const losses = reports.filter(y => balance(y) < 0);
  const minimum = losses.reduce((best, y) => !best || balance(y) < balance(best) ? y : best, null);
  const total = reports.reduce((sum, y) => sum + Math.round(balance(y) * 1000), 0);
  return {count: reports.length, gains: gains.length, losses: losses.length,
    zeros: reports.length - gains.length - losses.length,
    mean: reports.length ? total / (reports.length * 1000) : null,
    lastGain: gains.at(-1), minimum,
    provisional: reports.filter(y => preliminary(site.records[y])).length};
}

export function parameters(view, edition) {
  const [a, b] = view.sites;
  const q = new URLSearchParams({site:a.id});
  if (b) q.set('compare', b.id);
  if (view.from !== view.start) q.set('from', view.from);
  if (view.to !== view.end) q.set('to', view.to);
  q.set('year', view.year);
  if (edition) q.set('edition', edition);
  return q.toString();
}

function cell(value) {
  if (value == null) return '';
  if (typeof value === 'number') return String(value);
  let text = String(value);
  if (/^\s*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function csv(view, data) {
  const cols = ['glacier_id','glacier_name','year','annual_balance_m_we','annual_balance_unc_m_we',
    'winter_balance_m_we','summer_balance_m_we','used_in_summary','time_system','begin_date',
    'end_date','remarks','investigators','agencies','references','edition','citation'];
  const rows = view.years.flatMap(year => view.sites.map(site => {
    const r = site.records[year] ?? {};
    return [site.id,site.name,year,r.annual_balance,r.annual_balance_unc,r.winter_balance,
      r.summer_balance,view.shared.includes(year) ? 'yes' : 'no',r.time_system,r.begin_date,
      r.end_date,r.remarks,r.investigators,r.agencies,r.references,data.date,data.citation];
  }));
  return [cols,...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

// m of water over 1 m² × 1,000 L/m³. Work in whole litres at WGMS's
// published precision so decimal subtraction never invents a discrepancy.
export const litres = value => value == null ? null : Math.round(value * 1000);
export function squareMetre(record) {
  const annual = litres(record?.annual_balance);
  const winter = litres(record?.winter_balance);
  const summer = litres(record?.summer_balance);
  const complete = annual != null && winter != null && summer != null;
  return {annual, winter, summer, reconciled: complete ? winter + summer === annual : null};
}

// Use actual same-site pairs only. Keep the source annual value authoritative
// and omit non-additive rows from this illustration, never from the explorer.
export function winterPairs(sites) {
  const pairs = [];
  for (const site of sites) {
    const winters = new Map();
    for (const year of yearsOf(site)) {
      const measured = squareMetre(site.records[year]);
      if (!measured.reconciled || measured.winter <= 0 || measured.summer >= 0) continue;
      const seen = winters.get(measured.winter) ?? [];
      const later = {year, ...measured};
      for (const earlier of seen) {
        if (earlier.summer === later.summer) continue;
        pairs.push({site, earlier, later, key: [site.id,earlier.year,later.year].join('-')});
      }
      seen.push(later);
      winters.set(measured.winter, seen);
    }
  }
  return pairs;
}

export function derivedSummer(record) {
  return /(?:Bs calculated from reported Ba and Bw|summer_balance: Calculated from reported annual_balance and winter_balance)\b/i.test(record?.remarks ?? '');
}
