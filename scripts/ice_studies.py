"""Read-only studies tied to a reviewed WGMS release and its source notes."""
from decimal import Decimal
from html import escape
import json
from urllib.parse import urlencode

EDITION = "2026-02-10"
STUDIES = {
    "peyto-glacier": ("When did Peyto Glacier last gain mass?", ["57"], 1966, 2000),
    "athabasca-glacier": ("Athabasca Glacier mass loss by year", ["7"], 2013, 2024),
    "helm-and-place": ("Helm and Place glaciers in B.C. compared year by year", ["45","41"], 1975, 2023),
    "meighen-and-devon": ("Meighen and Devon ice caps in the 2011 melt year", ["16","39"], 1961, 2011),
}


def signed(value):
    return f"{value:+.3f}".replace("-", "−")


def study(slug, by_id):
    title, identifiers, first, focus = STUDIES[slug]
    sites = [by_id[k] for k in identifiers]
    years = list(range(first, 2026))
    series = [{int(y): Decimal(str(r["annual_balance"])) for y,r in site["records"].items()}
              for site in sites]
    common = [y for y in years if all(y in s for s in series)]
    a = series[0]
    if focus not in common or not all(v.is_finite() for s in series for v in s.values()):
        raise ValueError(f"Review the source for {slug}")
    if slug == "peyto-glacier":
        gains = [y for y in common if a[y] > 0]
        last = max(gains)
        low = min(common,key=a.get)
        if last != focus or len(common)!=len(years) or any(a[y]>=0 for y in common if y>last):
            raise ValueError("Check the Peyto run and observation gaps")
        lead = (f"Peyto Glacier last gained mass in {last} at {signed(a[last])} metres of water equivalent. "
                f"Each of the next {years[-1]-last} annual balances was negative, including the preliminary 2025 result.")
        detail = (f"Only {len(gains)} of the {len(common)} reported years were positive. The largest loss was in {low} "
                  f"({signed(a[low])} m w.e.). Investigators describe lost stakes and an estimate for 2023. "
                  "Use the year links to check measurement notes before treating two years alike.")
        headline = "Which years were positive?"
        highlight = ', '.join(map(str,gains))
    elif slug == "athabasca-glacier":
        low = min(common,key=a.get)
        missing = [str(y) for y in years if y not in common]
        if not missing or any(a[y]>=0 for y in common) or low!=focus:
            raise ValueError("Recheck Athabasca coverage")
        lead = (f"Athabasca Glacier lost mass in all {len(common)} reported years from {first} through 2025. "
                f"The most negative balance was {signed(a[low])} metres of water equivalent in {low}.")
        headline = "Which years are missing?"
        highlight = " and ".join(missing)
        detail = (f"The preliminary 2025 balance was {signed(a[2025])} m w.e. The difference from 2024 was just "
                  f"{abs(a[2025]-a[2024]):.3f} m w.e. The two missing years have no published annual balance in this extract. "
                  "Adding only the reported values would leave a gap in the history. A change in the glacier’s length requires a different measurement.")
    else:
        b = series[1]
        opposite = [y for y in common if a[y]*b[y]<0]
        if slug == "helm-and-place":
            lead = (f"Helm and Place glaciers had opposite signs in {len(opposite)} of {len(common)} shared years from {first} to 2025. "
                    f"In {focus} both lost mass, with a difference of {abs(a[focus]-b[focus]):.3f} m w.e.")
            headline = "When did one gain while the other lost?"
            highlight = ", ".join(map(str,opposite))
            detail = (f"In {focus}, Helm recorded {signed(a[focus])} and Place {signed(b[focus])} m w.e. "
                      "The paired comparison omits " + " and ".join(str(y) for y in years if y not in common) +
                      ". You can still inspect each available observation below.")
        else:
            if any(min(common,key=s.get)!=focus for s in series):
                raise ValueError("Recheck the two minimum years")
            lead = (f"Both Meighen Ice Cap and northwest Devon Ice Cap had their largest reported loss in {focus} "
                    f"over {len(common)} shared years. Their balances were {signed(a[focus])} and {signed(b[focus])} m w.e.")
            headline = "How far apart were the two readings in 2011?"
            highlight = f"{abs(a[focus]-b[focus]):.3f} m w.e."
            detail = (f"Meighen lost more mass per unit area. In {len(opposite)} other years one site gained while the other lost. "
                      "The Devon record covers its northwest sector. Both 2025 values are preliminary estimates based on air temperature.")
    return title, sites, series, years, focus, lead, headline, highlight, detail


def publish(stage,tool):
    payload=json.loads((stage/'editions'/f'{EDITION}.json').read_text())
    by_id = {s['id']:s for s in payload['sites']}
    if EDITION not in {e['date'] for e in json.loads((stage/'config.json').read_text())['editions']}:
        raise ValueError("Preserve the WGMS edition used by the studies")
    for slug in STUDIES:
        title, sites, series, years, focus, lead, headline, highlight, detail = study(slug,by_id)
        def link(y):
            query = dict(edition=EDITION,site=sites[0]['id'],to=years[-1],year=y)
            if len(sites)>1:
                query['compare']=sites[1]['id']
            query['from']=years[0]
            return '../../?'+escape(urlencode(query))+'#evidence'
        lines, charts = [], []
        limit = max(abs(v) for s in series for y,v in s.items() if y in years)
        for site, values in zip(sites,series):
            bars=[]
            for y in years:
                val=values.get(y)
                cls='gap' if val is None else 'gain' if val>0 else 'loss'
                size=100*abs(val)/limit if val is not None else 100
                bars.append(f'<i class="{cls}" style="height:{size:.2f}%"></i>')
            charts.append(f'<h3>{escape(site["name"])}</h3><div class="stripes" aria-hidden="true">{"".join(bars)}</div>'
                          f'<div class="ends"><span>{years[0]}</span><span>{years[-1]}</span></div>')
        for year in reversed(years):
            cells=[]
            for site,values in zip(sites,series):
                row=site['records'].get(str(year))
                if not row:
                    cells.append('<td>Missing</td>')
                    continue
                flag=' *' if 'prelim' in row.get('remarks','').lower() else ''
                cells.append(f'<td>{signed(values[year])}{flag}</td>')
            lines.append(f'<tr><th scope="row"><a href="{link(year)}">{year}</a></th>{"".join(cells)}</tr>')
        heads=''.join(f'<th scope="col">{escape(s["name"])}</th>' for s in sites)
        related=''.join(f'<li><a href="../{k}/">{v[0]}</a></li>' for k,v in STUDIES.items() if k!=slug)
        route=f'records/{slug}/'
        out=stage/route
        out.mkdir(parents=True)
        doc=f"""<!doctype html><html lang="en-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>{escape(title)} · CoolCode</title>
<meta name="description" content="{escape(lead)}"><meta name="referrer" content="no-referrer"><meta property="og:type" content="website"><meta property="og:site_name" content="CoolCode">
<meta property="og:title" content="{escape(title)}"><meta property="og:description" content="{escape(lead)}">
<meta property="og:url" content="https://coolcode.ca{tool['url']}{route}">
<link rel="canonical" href="https://coolcode.ca{tool['url']}{route}">
<link rel="icon" href="../../favicon.svg"><link rel="stylesheet" href="../../style.css">
<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body class="ice-study"><header><a href="../../">Glacier Ledger</a><a href="#annual">Annual table</a><a href="#method">Source</a></header>
<main data-no-coolcode-discovery><p class="stamp">Canada / WGMS · {years[0]}–{years[-1]}</p>
<h1>{escape(title)}</h1><p class="lead">{escape(lead)}</p>
<figure class="iceplot"><figcaption>Annual mass balance · metres of water equivalent</figcaption>
{''.join(charts)}<p>Teal above the line shows a gain. Orange below it shows a loss. Stripes mark missing years. The scale runs from −{limit:.3f} to +{limit:.3f} m w.e.</p></figure>
<section><h2>{headline}</h2><p class="standout">{highlight}</p><p>{escape(detail)}</p>
<p><a href="{link(focus)}">Inspect the {focus} measurement notes and chart →</a></p></section>
<section id="method"><h2>What the measurements tell us</h2>
<p>A balance of −1 m w.e. means a loss equal to a metre of water spread over the measured area. It cannot tell you the distance the terminus retreated. Survey dates and methods differ. A missing balance tells us nothing about that year’s change.</p>
<p>{escape(payload['citation'].replace(payload['doi'],''))}<a href="{escape(payload['doi'])}">{escape(payload['doi'])}</a></p>
<p>Credit to WGMS and its scientific collaboration network of investigators and agencies. Select a year for contributors, observation dates and individual remarks. <a href="{escape(payload['zip'])}">Original ZIP</a> · <a href="../../editions/{EDITION}.json">Canadian extract (JSON)</a></p></section>
<section id="annual"><h2>Annual measurements</h2>
<p>* Preliminary. All values are in m w.e. A negative sign indicates a loss.</p>
<table><thead><tr><th scope="col">Year</th>{heads}</tr></thead><tbody>{''.join(lines)}</tbody></table></section>
<section><h2>More ice records</h2><ul>{related}</ul></section></main>
<footer>By Jeffrey Dyer · <a href="../../">Glacier Ledger</a> · <a href="https://coolcode.ca/">CoolCode.ca</a></footer></body></html>"""
        (out/'index.html').write_text(doc,encoding='utf-8')
    home=stage/'index.html'
    items=''.join(f'<li><a href="./records/{s}/">{v[0]}</a></li>' for s,v in STUDIES.items())
    home.write_text(home.read_text().replace('<!-- ice-studies -->','<section class="ice-index"><h2>Read the Canadian ice records</h2><ul>'+items+'</ul></section>'))
