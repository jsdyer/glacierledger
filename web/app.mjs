import {selectView, range, summary, signed, csv, bounds, parameters, notation, yearSites, squareMetre, winterPairs, derivedSummer} from './model.mjs';

const byId = id => document.getElementById(id);
const tag = (name, text = '', css = '') => {
  const node = document.createElement(name);
  node.textContent = text;
  if (css) node.className = css;
  return node;
};
function link(text, href, css) {
  const a = tag('a', text, css);
  a.href = href;
  return a;
}
function shape(svg, name, attrs, value = '') {
  const it = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, val] of Object.entries(attrs)) it.setAttribute(key, val);
  it.textContent = value;
  svg.append(it);
  return it;
}
const assign = (id, value) => { byId(id).textContent = value; };
const mark = r => r ? signed(r.annual_balance) + ' m w.e.' : 'No annual value';
const viewURL = v => '?' + parameters(v, dataset.date);
let dataset, view, config, blobURL;

const amount = value => Math.abs(value).toLocaleString('en-CA');
const result = value => value > 0 ? 'gain' : value < 0 ? 'loss' : 'no net change';

async function copyLink(path, id, message) {
  const url = new URL(path, location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    assign(id, message);
  } catch {
    const field = tag('input');
    field.readOnly = true;
    field.value = url;
    field.setAttribute('aria-label', 'Link to copy');
    byId(id).replaceChildren(field);
    field.select();
  }
}

function pairPanel({site, earlier, later}) {
  const years = [earlier, later];
  const max = Math.max(earlier.winter, -earlier.summer, -later.summer);
  const note = years.filter(y => derivedSummer(site.records[y.year])).map(y => y.year);
  assign('pair-message','');
  assign('winter-caption', site.name + ' · ' + earlier.year + ' & ' + later.year);
  byId('winter-gain').replaceChildren('In each winter, ' + site.name +
    ' gained the equivalent of ', tag('strong', amount(earlier.winter) + ' litres of water per square metre'),
    ', averaged over the surveyed area.');
  byId('summer-bars').replaceChildren(...years.map(y => {
    const card = tag('article');
    const h = tag('h3', y.year);
    const flag = notation(site.records[y.year]);
    if (flag) h.append(tag('span', flag, 'flag'));
    card.append(h);
    for (const [name, value] of [['Winter gain', y.winter], ['Summer loss', y.summer]]) {
      const label = tag('p', name);
      label.append(tag('b', amount(value) + ' L/m²'));
      const track = tag('div', '', 'track');
      track.setAttribute('aria-hidden','true');
      const fill = tag('i', '', value < 0 ? 'summer' : 'winter');
      fill.style.width = 100 * Math.abs(value) / max + '%';
      track.append(fill);
      card.append(label, track);
    }
    const balance = y.annual ? 'Annual ' + result(y.annual) + ' of ' + amount(y.annual) + ' L/m²' : 'No net change';
    card.append(tag('strong', balance, y.annual > 0 ? 'positive' : y.annual < 0 ? 'negative' : ''));
    const v = selectView(dataset, {site:site.id, year:y.year});
    card.append(link('Check the ' + y.year + ' record', viewURL(v) + '#evidence'));
    return card;
  }));
  const larger = earlier.summer < later.summer ? earlier : later;
  const smaller = larger === earlier ? later : earlier;
  assign('season-reading', 'The summer loss was ' + amount(larger.summer - smaller.summer) +
    ' L/m² greater in ' + larger.year + ' than in ' + smaller.year + '. ' +
    (smaller.annual > 0 && larger.annual < 0 ?
      smaller.year + ' ended with a gain and ' + larger.year + ' with a loss.' :
      smaller.annual === 0 || larger.annual === 0 ?
        'In ' + (smaller.annual === 0 ? smaller : larger).year + ' the two seasons balanced exactly.' :
        'Both years ended with a net ' + result(smaller.annual) + '.'));
  byId('derived').hidden = !note.length;
  assign('derived', 'For ' + note.join(' and ') +
    ', the source says the summer balance was calculated from the annual and winter balances.');
}

function winters() {
  const pairs = winterPairs(dataset.sites);
  if (location.hash.startsWith('#winters-') && !pairs.some(p => '#winters-' + p.key === location.hash)) {
    byId('notice').hidden = false;
    assign('notice', 'This winter comparison is unavailable in the selected edition. Check the site, years and edition.');
  }
  if (!pairs.length) return;
  const start = config.winterPair;
  const preferred = start && [start.site, ...start.years].join('-');
  const first = pairs.findIndex(p => p.key === preferred);
  if (first > 0) pairs.unshift(...pairs.splice(first, 1));
  const requested = pairs.find(p => '#winters-' + p.key === location.hash);
  const initial = requested ?? pairs[0];
  byId('winters').hidden = false;
  options('pair', pairs.map(({site, earlier, later, key}) =>
    [key, site.name + ' · ' + earlier.year + ' & ' + later.year]), initial.key);
  const count = new Set(pairs.map(p => p.site.id)).size;
  const opposite = pairs.filter(p => p.earlier.annual * p.later.annual < 0).length;
  assign('pair-coverage', 'WGMS ' + dataset.date + ' · ' + pairs.length + ' matching ' +
    (pairs.length === 1 ? 'pair' : 'pairs') + ' across ' + count + (count === 1 ? ' site.' : ' sites.') +
    ' In ' + opposite + ' of these, one year ended with a gain and the other with a loss. A year can appear in multiple pairs.');
  byId('next-pair').hidden = byId('pair').parentElement.hidden = pairs.length === 1;
  const reveal = open => {
    byId('seasons').hidden = !open;
    byId('reveal').setAttribute('aria-expanded', open);
    assign('reveal', open ? 'Hide comparison ↑' : 'See both summers ↓');
  };
  const selected = () => pairs[byId('pair').selectedIndex];
  const updateHash = () => history.replaceState(null, '', location.pathname + location.search +
    (byId('seasons').hidden ? '' : '#winters-' + selected().key));
  byId('reveal').onclick = () => {
    reveal(byId('seasons').hidden);
    updateHash();
  };
  byId('pair').onchange = () => {
    pairPanel(selected());
    updateHash();
    byId('summer-bars').scrollIntoView({block:'nearest'});
  };
  byId('next-pair').onclick = () => {
    byId('pair').selectedIndex = (byId('pair').selectedIndex + 1) % pairs.length;
    byId('pair').onchange();
  };
  byId('pair-copy').onclick = () => {
    const {site, earlier, key} = selected();
    const v = selectView(dataset, {site:site.id, year:earlier.year});
    copyLink(viewURL(v) + '#winters-' + key, 'pair-message', 'Pair link copied.');
  };
  pairPanel(initial);
  if (requested || location.hash === '#winters') {
    reveal(true);
    byId('winters').scrollIntoView();
  }
}

function plot(site) {
  const panel = tag('div', '', 'plot');
  const caption = tag('div', '', 'plot-label');
  caption.append(tag('h3', site.name), tag('span'));
  panel.append(caption);
  const svg = shape(panel, 'svg', {role:'img', 'aria-label':
    site.name + ', annual balance in m w.e. Each year is in the table below.'});
  byId('plots').append(panel);
  const width = Math.max(200, panel.clientWidth);
  const {high, low, years, from, to} = view;
  const x0 = 32;
  const step = (width - x0 - 5) / years.length;
  const height = view.sites.length === 1 ? (width < 480 ? 147 : 187) : 118;
  const y = n => 14 + (high - n) * height / (high - low);
  const x = i => x0 + (i + 0.5) * step;
  const barWidth = Math.min(56, step * .78);
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + (height + 47));
  svg.style.height = (height + 47) + 'px';
  for (const tick of range(low, high)) {
    if (tick && tick !== low && tick !== high && (high-low) > 5 && tick % 2) continue;
    shape(svg, 'line', {x1:x0, x2:width - 4, y1:y(tick), y2:y(tick), class:tick ? 'grid' : 'base'});
    shape(svg, 'text', {x:x0 - 8, y:y(tick)+4, 'text-anchor':'end'}, (tick > 0 ? '+' : '') + tick);
  }
  const selected = shape(svg, 'rect', {x:0, y:1, width:Math.max(6,barWidth+3), rx:2,
    height:height+26,class:'locator'});
  selected.dataset.step = step;
  selected.dataset.x0 = x(0);
  const tickYears = [from];
  for (let year = from+1; year < to; year++) {
    if ((year - tickYears.at(-1)) * step >= 62 && (to-year) * step >= 62 &&
      (step >= 62 || year % (step > 5 ? 5 : 10) === 0)) tickYears.push(year);
  }
  if (to !== from) tickYears.push(to);
  for (const [i,year] of years.entries()) {
    const r = site.records[year];
    const v = r?.annual_balance;
    if (v) {
      const size = Math.max(1.6, Math.abs(y(v) - y(0)));
      shape(svg, 'rect', {x:x(i)-barWidth/2, y:v>0 ? y(0)-size : y(0), width:barWidth,
        height:size, rx:Math.min(barWidth/6, 1.8), class:v>0 ? 'gain' : 'loss'});
    } else if (r) {
      shape(svg, 'circle', {cx:x(i), cy:y(0), r:3, class:'zero'});
    } else {
      const d = Math.min(3,step*.32);
      shape(svg, 'path', {d:'M'+(x(i)-d)+','+(y(0)-d)+'l'+(d*2)+','+(d*2)+'m0,'+(-d*2)+'l'+(-d*2)+','+(d*2), class:'blank'});
    }
    if (tickYears.includes(year)) {
      shape(svg, 'text', {x:Math.min(x(i),width-17), y:height+43, 'text-anchor':'middle'}, year);
    }
    const region = shape(svg, 'rect', {x:x0+i*step, y:0, width:step, height:height+47, class:'touch'});
    shape(region, 'title', {}, year + ' · ' + mark(r));
    region.addEventListener('click', () => choose(year));
  }
}

function plots() {
  byId('plots').replaceChildren();
  view.sites.forEach(plot);
  locate();
}
function locate() {
  document.querySelectorAll('.plot-label span').forEach((label,index) => {
    const r = view.sites[index].records[view.year];
    label.textContent = view.year + ' · ' + mark(r) + (notation(r) ? ' · ' + notation(r) : '');
  });
  for (const node of document.querySelectorAll('.locator')) {
    const centre = Number(node.dataset.x0) + (view.year-view.from) * Number(node.dataset.step);
    node.setAttribute('x', centre - Number(node.getAttribute('width')) / 2);
  }
}
function rows() {
  assign('caption', 'Annual balance in m w.e. · WGMS ' + dataset.date);
  const tr = tag('tr');
  for (const label of ['Year', ...view.sites.map(site => site.name)]) {
    const th = tag('th', label);
    th.scope = 'col';
    tr.append(th);
  }
  byId('columns').replaceChildren(tr);
  byId('rows').replaceChildren(...[...view.years].reverse().map(year => {
    const row = tag('tr');
    row.dataset.year = year;
    const th = tag('th');
    th.scope = 'row';
    const a = link(year, viewURL({...view, year})+'#evidence');
    a.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      choose(year);
      byId('evidence').scrollIntoView();
      byId('evidence-title').focus({preventScroll:true});
    });
    th.append(a);
    row.append(th);
    for (const site of view.sites) {
      const r = site.records[year];
      const td = tag('td', signed(r?.annual_balance));
      if (notation(r)) td.append(tag('small', notation(r)));
      row.append(td);
    }
    return row;
  }));
}

function inspect(site) {
  const r = site.records[view.year];
  const summary = tag('article');
  summary.append(tag('h3', site.name + ' · ' + view.year));
  summary.append(tag('strong', mark(r), r?.annual_balance < 0 ? 'negative' : r?.annual_balance > 0 ? 'positive' : ''));
  if (notation(r)) summary.append(tag('span', notation(r), 'flag'));
  if (r && (r.winter_balance != null || r.summer_balance != null)) {
    summary.append(tag('p', 'Winter ' + signed(r.winter_balance) + ' · Summer ' + signed(r.summer_balance)));
  }
  const {annual, reconciled} = squareMetre(r);
  if (annual != null) {
    summary.append(tag('p', annual === 0 ? 'The reported year broke even.' :
      'Net ' + result(annual) + ' equivalent to ' + amount(annual) +
      (Math.abs(annual) === 1 ? ' litre' : ' litres') + ' of water per square metre.', 'translation'));
    if (reconciled === false) summary.append(tag('p',
      'The two seasons do not add up to the published annual figure. We use the annual figure as reported.', 'caution'));
    if (derivedSummer(r)) summary.append(tag('p',
      'The source calculated summer balance from the annual and winter balances.', 'caution'));
  }
  byId('snapshot').append(summary);
  const evidence = tag('article');
  evidence.append(tag('h3', site.name), tag('div', 'WGMS ID ' + site.id + ' · ' +
    Math.abs(site.lat).toFixed(3) + '° N, ' + Math.abs(site.lon).toFixed(3) + '° W', 'geo'));
  evidence.append(tag('p', 'Annual balance · ' + mark(r) +
    (r?.annual_balance_unc == null ? '' : ' (estimated random error ±' + r.annual_balance_unc + ' m w.e.)')));
  if (r) {
    if (r.winter_balance != null || r.summer_balance != null) {
      const season = value => value == null ? 'No value' : signed(value) + ' m w.e.';
      evidence.append(tag('p', 'Winter · ' + season(r.winter_balance) + ' / Summer · ' + season(r.summer_balance)));
    }
    if (r.begin_date || r.end_date || r.time_system) evidence.append(tag('p',
      (r.begin_date || 'Unknown start') + ' to ' + (r.end_date || 'unknown end') +
      (r.time_system ? ' · ' + r.time_system + ' dates' : '')));
    for (const [key, label] of [['remarks','WGMS notes'],['investigators','Investigators'],['agencies','Agencies'],['references','References']]) {
      if (!r[key]) continue;
      const p = tag('p');
      p.append(tag('b', label + ' · '), r[key]);
      evidence.append(p);
    }
  }
  byId('credits').append(evidence);
}

function network(year) {
  const sites = yearSites(dataset,year);
  const gains = sites.filter(s => s.records[year].annual_balance > 0).length;
  const losses = sites.filter(s => s.records[year].annual_balance < 0).length;
  assign('network-title', year + ' · ' + sites.length + ' reporting ' + (sites.length === 1 ? 'site' : 'sites') + ' in Canada');
  assign('network-caption', 'Gains ' + gains + ' · Losses ' + losses + ' · Zero ' + (sites.length-gains-losses) + ' (m w.e.)');
  const [a,b] = view.sites;
  byId('network-rows').replaceChildren(...sites.map(s => {
    const tr = tag('tr');
    const th = tag('th');
    th.scope = 'row';
    th.append(link(s.name, viewURL(selectView(dataset, {site:s.id,year}))));
    const observation = s.records[year];
    const value = tag('td',signed(observation.annual_balance));
    if (notation(observation)) value.append(tag('small',notation(observation)));
    const action = tag('td');
    if (a === s || b === s) action.textContent = 'Selected';
    else {
      const compare = link('Compare',viewURL(selectView(dataset,{site:a.id,compare:s.id,year})));
      compare.setAttribute('aria-label','Compare ' + a.name + ' with ' + s.name);
      action.append(compare);
    }
    tr.append(th,value,action);
    return tr;
  }));
}

function choose(year, update = true) {
  if (!view.years.includes(year)) return;
  view.year = year;
  assign('selected', year);
  byId('year').value = year;
  byId('previous').disabled = year === view.from;
  byId('next').disabled = year === view.to;
  assign('message','');
  assign('evidence-title', year + ' · WGMS records');
  byId('snapshot').replaceChildren();
  byId('credits').replaceChildren();
  view.sites.forEach(inspect);
  for (const row of byId('rows').children) row.classList.toggle('picked', +row.dataset.year === year);
  locate();
  network(year);
  if (update) {
    history.replaceState(null,'',viewURL(view));
    byId('notice').hidden = true;
  }
}

function report() {
  const [a,b] = view.sites;
  const n = view.shared.length;
  const gaps = view.years.length - n;
  const dates = view.from === view.to ? view.from : view.from + '–' + view.to;
  assign('period', dates);
  assign('span-title', b ? 'Comparing shared years' : 'Balance over the period');
  const note = !n ? (b ? 'No shared annual values in this period. Try another site or year range.' :
    'No annual values in this period. Try the full span.') :
    n + ' of ' + view.years.length + (view.years.length === 1 ? ' year' : ' years') +
    (b ? ' with both balances' : ' with a balance') + ' · ' + dates;
  assign('span-note', note);
  byId('stats').replaceChildren();
  for (const site of view.sites) {
    const block = tag('article');
    const summaryData = summary(site,view.shared);
    const {mean,gains,losses,zeros,minimum,lastGain,provisional} = summaryData;
    block.append(tag('h3',site.name));
    if (n) {
      block.append(tag('strong', 'Mean ' + signed(mean) + ' m w.e. per year'));
      block.append(tag('p', 'Gains ' + gains + ' · Losses ' + losses + ' · Zero ' + zeros + (provisional ? ' · ' + provisional + ' preliminary' : '')));
      for (const [year,label] of [[lastGain,'Last gain'],[minimum,'Largest loss']]) {
        if (year == null) continue;
        const value = site.records[year].annual_balance;
        const button = tag('button',label + ' · ' + year + ' (' + signed(value) + ')', 'inspect');
        button.addEventListener('click', () => {
          choose(year);
          byId('year').focus();
          byId('plots').scrollIntoView({block:'center'});
        });
        block.append(button);
      }
    } else block.append(tag('p',summary(site,view.years).count + ' annual values on file in this range.'));
    byId('stats').append(block);
  }
  assign('method', !n ? '' : 'Each mean sums ' + (b ? 'only the shared annual balances' : 'the available annual balances') +
    ' and divides by ' + n + '. ' + (gaps ? 'Missing years are excluded. ' : '') +
    'Every included year counts equally, including any preliminary values. The chart and CSV show the entire range.');
}
function options(id, pairs, value) {
  const control = byId(id);
  control.replaceChildren(...pairs.map(([key,label]) => new Option(label,key)));
  control.value = value;
}
function render(input, update = true) {
  view = selectView(dataset, input, config.start.site);
  const [a,b] = view.sites;
  const all = dataset.sites.map(s => [s.id, s.name + ' (' + Object.keys(s.records).length + ')']);
  options('site',all,a.id);
  options('compare',[['','One site only'],...all.filter(([id]) => id!==a.id)], b?.id ?? '');
  const available = range(view.start,view.end).map(y=>[y,y]);
  options('from', available, view.from);
  options('to', available, view.to);
  const slider = byId('year');
  slider.min = view.from;
  slider.max = view.to;
  slider.disabled = view.from === view.to;
  byId('reset').disabled = view.from === view.start && view.to === view.end;
  report();
  rows();
  plots();
  choose(view.year, update);
  if (blobURL) URL.revokeObjectURL(blobURL);
  blobURL = URL.createObjectURL(new Blob([csv(view,dataset)], {type:'text/csv;charset=utf-8'}));
  byId('download').download = 'wgms-ca-' + view.sites.map(s=>s.id).join('-') + '-' + view.from + '-' + view.to + '.csv';
  byId('download').href = blobURL;
}

function controls() {
  const sites = () => ({site:byId('site').value, compare:byId('compare').value});
  byId('site').onchange = () => render(sites());
  byId('compare').onchange = () => {
    const choice = {...sites(),year:view.year};
    if (view.from !== view.start || view.to !== view.end) {
      choice.from = view.from;
      choice.to = view.to;
    }
    render(choice);
  };
  for (const id of ['from','to']) byId(id).onchange = () => {
    let from = +byId('from').value, to = +byId('to').value;
    if (from > to) {
      if (id === 'from') to = from;
      else from = to;
    }
    render({...sites(),from,to,year:Math.max(from,Math.min(view.year,to))});
  };
  byId('reset').onclick = () => render({...sites(),year:view.year});
  byId('year').oninput = e => choose(+e.target.value);
  byId('previous').onclick = () => choose(view.year-1);
  byId('next').onclick = () => choose(view.year+1);
  byId('copy').onclick = () => copyLink(viewURL(view), 'message', 'View copied.');
  byId('line').onclick = () => { byId('records').open = true; };
  byId('edition').onchange = e => { location.search = '?' + parameters(view, e.target.value); };
  let previousWidth = byId('plots').clientWidth;
  new ResizeObserver(entries => {
    const width = entries[0].target.clientWidth;
    if (width !== previousWidth) {
      previousWidth = width;
      plots();
    }
  }).observe(byId('plots'));
}

async function get(url) {
  const response = await fetch(url, {credentials:'omit', referrerPolicy:'no-referrer'});
  if (!response.ok) throw new Error('Unavailable edition');
  return response.json();
}
async function start() {
  const query = new URLSearchParams(location.search);
  config = await get('./config.json');
  const edition = config.editions.find(x => x.date === query.get('edition')) ?? config.editions[0];
  dataset = await get('./editions/' + edition.date + '.json');
  if (dataset.date !== edition.date || dataset.sha256 !== edition.sha256) throw new Error('Mismatched edition');
  const [start,end] = bounds(dataset.sites);
  const count = dataset.sites.length;
  const readings = dataset.canadianRows - dataset.blankAnnual;
  assign('scope','Canada · ' + count + ' sites · ' + start + '–' + end);
  assign('coverage','The ' + dataset.date + ' edition has ' + readings + ' annual values at ' + count +
    ' Canadian sites, including ice caps, an ice rise and an ice shelf. Counts beside each name show reported years. ' +
    dataset.sites.filter(s => s.records[end]).length + ' sites have a value for ' + end +
    '. The sites do not represent all of Canada’s ice.');
  options('edition', config.editions.map(e => [e.date,e.date]), edition.date);
  byId('release').hidden = config.editions.length < 2;
  byId('source').append(dataset.citation.replace(dataset.doi,''),link(dataset.doi,dataset.doi),'. ' + dataset.terms + '.');
  for (const a of document.querySelectorAll('.archive')) a.href = dataset.zip;
  document.querySelector('.sources .archive').textContent = 'WGMS ' + dataset.date + ' ZIP ↗';
  byId('examples').append(tag('span','Try'));
  for (const ex of config.examples) {
    const v = selectView(dataset,ex,config.start.site);
    if (v.sites[0].id !== ex.site || v.sites[1]?.id !== ex.compare || ex.year !== v.year) continue;
    byId('examples').append(link(ex.label,viewURL(v)));
  }
  byId('explorer').hidden = false;
  const input = query.has('site') || query.has('year') || query.has('compare') || query.has('from') || query.has('to') ?
    Object.fromEntries(query) : config.start;
  render(input,false);
  const invalid = ['site','compare','from','to','year','edition'].some((k,i) =>
    query.has(k) && query.get(k) !== String([view.sites[0].id,view.sites[1]?.id ?? '',view.from,view.to,view.year,dataset.date][i]));
  byId('notice').hidden = !invalid;
  assign('notice', invalid ? 'Part of this link is unavailable. Check the selected sites, dates and edition below.' : '');
  byId('evidence-title').tabIndex = -1;
  controls();
  winters();
  if (location.hash === '#records') byId('records').open = true;
  if (['#records','#evidence','#report','#about'].includes(location.hash)) byId(location.hash.slice(1)).scrollIntoView();
}
start().catch(error => {
  byId('explorer').hidden = true;
  byId('notice').hidden = false;
  assign('notice','Could not load the glacier records. Reload this page or check the source files.');
  console.error(error);
});
