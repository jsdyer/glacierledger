# Glacier Ledger

By Jeffrey Dyer

[Explore Canadian glacier mass balance](https://coolcode.ca/glacierledger/) by site and hydrological year. Select two sites for charts on the same scale. The year slider, arrow buttons, bars and accessible annual rows all select the same record. Open the reporting sites list to find another glacier with data that year. The browser can export the chosen window as CSV or copy an address that restores the selection.

<!-- coolcode:guide -->
Peyto Glacier gained mass in 8 of 60 reported years from 1966 to 2025. Compare Peyto with Place Glacier to see how a gap in 2014 changes the years used for their averages.
Read the annual tables to see which years were missing at Athabasca, when Peyto last gained mass or when the signs differed at Helm and Place. Select a year to open its investigators’ notes.
<!-- /coolcode:guide -->

## Check a result

- [Peyto's last gain in this edition](https://coolcode.ca/glacierledger/?site=57&year=2000) is +0.810 m w.e. WGMS flags the 2025 value as preliminary.
- [Compare 2023 at Peyto and Place](https://coolcode.ca/glacierledger/?site=57&compare=41&year=2023). The annual balances are −2.760 and −3.721 m w.e. Peyto's investigators report losing stakes and estimating net balance from stake and geodetic information. Select the source notes for dates, contributors and original remarks.
- [Inspect the 2014 gap](https://coolcode.ca/glacierledger/?site=57&compare=41&year=2014). Only Peyto reports a value. The full two-site charts span 1965–2025, but the summary for both sites uses the same 59 years. It excludes 1965 and 2014. Mean balances are −0.795 and −1.024 m w.e. per year.
- [Compare two Arctic ice caps](https://coolcode.ca/glacierledger/?site=16&compare=39&year=2011) or open [White Glacier](https://coolcode.ca/glacierledger/?site=0&year=2025), whose valid identifier is zero.

## Evidence and limits

WGMS (2026): Fluctuations of Glaciers (FoG) Database. World Glacier Monitoring Service (WGMS), Zurich, Switzerland. https://doi.org/10.5904/wgms-fog-2026-02-10

The publisher offers [open access with correct citation](https://wgms.ch/data_databaseversions/). Credit WGMS and its scientific collaboration network of investigators and agencies when reusing the data. Contributors, flags and references are retained with each available record. The code and original illustration are independent of WGMS.

The [original scientific release](https://wgms.ch/downloads/DOI-WGMS-FoG-2026-02-10.zip) is pinned by SHA-256 in [web/config.json](web/config.json). To reproduce an annual number, open `data/mass_balance.csv`, select `country=CA`, and match the displayed `glacier_id` and `year`. The value comes from `annual_balance` in metres of water equivalent (m w.e.). The source already uses metres. The Canadian subset has 767 rows including 56 blank annual balances. We keep all 711 reported annual balances at 52 sites for 1959–2025. Only 10 sites have 2025 values. The name and coordinates come from `data/glacier.csv` via the corresponding country, ID and short name. The display uses the first name in the publisher's list.

- A positive number means mass gain averaged over the site's measured area. A negative number means loss. A metre of water equivalent describes the depth of water with the same mass per unit area. It cannot establish ice thickness change or distance of retreat.
- The year identifies an accumulation and melt cycle. The calendar dates can vary. The page shows winter and summer balances where supplied. We use the reported annual balance directly even when seasonal values are absent or rounded.
- Means are the sum of available values divided by their count, with equal weight for each included year. Two-site means, counts, last gains and largest losses use only shared years. The earliest year wins tied largest losses. Empty years stay blank, while measured zeros count. Gaps can be outside the survey span or within it. No national trend is inferred.
- The page rounds display values to three decimals. Bar heights have a small visibility minimum for tiny nonzero values. Follow the numeric rows for exact values. The error figure, where available, is WGMS's estimate of random error. The mean does not propagate errors.
- Preliminary and estimated labels reflect specific wording in WGMS remarks. Other flags may refer to area or other fields. Check the original notes for context. The absence of a label cannot establish that a measurement is final.
- The CSV includes every site-year in the selected window, even if no balance is available. The `used_in_summary` column identifies the denominator. Text with formula-like prefixes receives an apostrophe for spreadsheet safety.

## Expand or customize

Edit [web/config.json](web/config.json). The first entry in `editions` is the default. The `start` selection and each named example use a string `site` ID, optional string `compare` ID and numeric `year`. An optional `from` and `to` narrow the range. For a new example, append `{"label":"White Glacier in 2022","site":"0","year":2022}` to `examples`. No data refresh is needed for an existing site. The full selector and time bounds come from the active file. Examples unavailable in an older edition are omitted. Each saved address can specify `edition=2026-02-10`. Other parameters are `site`, `compare`, `from`, `to` and `year`.

This is an intentionally fixed scientific edition, with no background updates, API keys or scheduled workflow. For a new edition, download the official ZIP and independently review its publication date, hash, schema, units, licence, data flags and coverage. Prepend a new date, HTTPS archive URL and reviewed SHA-256 to `editions`. Preserve previous files and configuration entries. The selector appears when more than one edition is available. Adapt the importer first if fields, precision, units or flag conventions change. Review changes to IDs, annual counts and known records, then update the examples, guide, snapshot tests and catalogue source details. The importer refuses an unexpected hash before opening the file.

Reproduce the checked extract using Python 3.12 or later, with the archived ZIP saved outside the repository.

```sh
curl --fail --location https://wgms.ch/downloads/DOI-WGMS-FoG-2026-02-10.zip --output /tmp/wgms-fog.zip
sha256sum /tmp/wgms-fog.zip
python3 scripts/extract.py /tmp/wgms-fog.zip --edition 2026-02-10
```

## Test and publish

The normal build is offline. Node 24 and Python run the app tests. Playwright is used only for browser checks.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Review the desktop and phone screenshots in `browser-checks/`. Commit reviewed source and extracts with the GitHub noreply identity and push to `main` using `git push origin main`. Never commit `dist/`. The Pages workflow checks and publishes that directory. Verify the live chart, selected year and CSV before syncing the catalogue, README guide and edition review via the [CoolCode lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md).

## Privacy

Selection, arithmetic and CSV export run in the browser. This tool stores no preferences and makes no user-triggered API calls. Static assets, the edition and shared CoolCode navigation and anonymous counter load from CoolCode. The URL includes public site IDs and years, so sharing or reopening a view sends them to the host. Clicking an external source opens that provider. See [CoolCode commitments](https://coolcode.ca/about/#our-commitments).

## Annual studies

The ordinary offline build regenerates four `records/` pages with `scripts/ice_studies.py`. They use the reviewed 2026-02-10 edition through 2025. Keep that entry in the edition list when adding an edition so that source links still reproduce the records. For a new study, add its slug, site IDs, range and focus year to `STUDIES` and review the interpretation against the source notes. Preserve flags, missing years and the WGMS credit. Compare the selected year in the explorer, run the tests and build above and add new routes to the catalogue use cases. Publish on main.
