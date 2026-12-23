# Filing Delta

A public, browser-based SEC EDGAR explorer at [coolcode.ca/filingdelta/](https://coolcode.ca/filingdelta/). Compare reported financial periods, inspect different values reported for an identical period, and follow the original filings. No API key or financial account is needed.

<!-- coolcode:guide -->
Search Canadian and US companies by name, ticker or SEC company number. Try RBC, select annual revenue in Canadian dollars and compare two years. Under “When the same figure changes”, open a year to see how different filings described that same period. A changed amount can reflect an accounting change or a correction. Coverage varies by company and collection date. Five Canadian banks also link to their complaint records in OBSI Ledger.
<!-- /coolcode:guide -->

## What works

- Search the curated company sample by name, ticker or SEC CIK.
- Select a US GAAP or IFRS financial concept and a reporting currency. Revenue aliases remain distinct concepts; the most recently reported revenue concept is the default.
- Compare two annual, roughly quarterly, half-year, nine-month or point-in-time periods. Exact start/end dates remain visible. Different currencies or duration types are not combined.
- Choose a bar from the ten most recent unambiguous periods to set period A. Choose B in the comparison controls or use the swap button to reverse the difference. Both periods are marked in the chart and ledger.
- Copy a comparison link to pin the company, capture, measure, currency, period basis and exact dates while that capture is available. From a changed row in the ledger, jump to the filings for that period. Download all underlying filing-level facts for the current filter as CSV.
- Inspect different values reported for **the same company, taxonomy/concept, currency, start and end dates**. Expand each period to see the original filing links.
- Filter recent financial filings by form, including 10-K, 10-Q, 20-F, 40-F, 6-K, 8-K and their amendments.
- Select an earlier retained collection capture, export a company JSON receipt and inspect source-response SHA-256 hashes.

For an interesting comparison, select **Royal Bank of Canada → Revenue → CAD → Annual**. Some exact periods have different values across filings; open the linked original reports to establish the accounting explanation. The first capture also contains historical SEC filing facts. These records do **not** imply the tool has been collecting since 2018.

The optional OBSI cross-links use exact SEC company numbers in web/app.mjs. Verify each banking row in OBSI Ledger and update both projects when adding a match. OBSI counts and consolidated financial statements cover different activities and periods. No complaint rate is inferred.

## Sources and limitations

[SEC EDGAR API documentation](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) and [SEC developer resources](https://www.sec.gov/about/developer-resources).

The collector fetches each company's public Submissions and Company Facts JSON. No registration is required. SEC's API does not support browser CORS, so visitors query published local snapshots, not a proxy or the live SEC API.

Company Facts includes selected standardized, whole-entity US GAAP/IFRS facts. This tool retains only the concepts listed in `scripts/collect.py` and periods ending in 2018 or later. Custom tags, segment data, many metrics and older periods are excluded. An absent concept is not a zero. The submissions shelf uses the SEC **recent** window, which varies in length; it does not traverse older referenced submission files. Financial facts can contain filings outside that recent shelf and retain independent accession links.

Country labels identify the company; they do not dictate reporting currency. Figures are not currency-converted. “Annual” and “~3 months” are duration groupings, not promises that fiscal and calendar quarters align. We never subtract year-to-date facts to invent quarterly values. Differences use the latest available report for each exact period; a percentage is the difference divided by the absolute comparison value. No percentage is shown for zero. The comparison is withheld for different duration types, durations more than 14 days apart or ambiguous values within the relevant filing.

A changed value is a comparison signal, not an accounting conclusion. Recasts, corrections and reporting context differences can all matter. The source filing is authoritative. Different tags are never merged into a supposedly continuous series.

## Refresh and retained history

`.github/workflows/pages.yml` runs at **08:45 UTC daily**, on pushes/PRs and manually. Schedules may be delayed by GitHub. The visible capture time marks the start of a successful collection. Manual runs offer `refresh_data`. PR builds are offline.

The collector requests two files per company sequentially, at least one second apart. Temporary connection failures and selected server errors get up to two retries with backoff. The collector identifies itself with the following user agent.

```
CoolCode FilingDelta Jeffrey Dyer jeffdyer@gmail.com
```

This identifies the app and contact under SEC fair access and remains well below the SEC's 10 requests/second limit. `SEC_USER_AGENT` can override the identity for a fork; it must include a contact email. No secret is required for this deployment.

All responses for every configured company must parse and validate before a new snapshot is written. Persistent HTTP failures, invalid CIKs, malformed values or empty company results abort the refresh. The deployment and committed prior capture remain unchanged. Source response hashes identify the fetched inputs; the published data is a filtered normalized derivative, not the full raw API responses.

The UTC timestamp marks the start of each collection. Older schema 1 captures contain all companies inline. Schema 2 stores a small directory and dated SEC source receipts in `data/history/<UTC-timestamp>.json`. Each digest identifies a gzip-compressed JSON record in `data/companies/<digest>.bin`. Unchanged records are reused across dates and removed only after their last reference expires. The browser uses DecompressionStream to open one selected record at a time. The company JSON export combines the record with its dated receipts. The index in `data/index.json` selects the latest. The latest 90 successful captures are published in the date selector; older committed captures remain retrievable through Git history. This bounds the static site size while preserving the filing-level history within each snapshot. The workflow validates data, runs unit checks and browser smoke tests, and only then commits the data update and publishes. Git history additionally preserves changes. A new app initially has one collection capture; source filing history can already be much older.

## Add companies to the watchlist

Edit `COMPANIES` in `scripts/collect.py`. Each entry is `("10-digit SEC CIK", "country label", "display name")`; keep the CIK as a quoted string with leading zeroes. Find it on the company's SEC EDGAR company page. Do not put a stock ticker in the CIK field or repeat an existing CIK.

Pushing a collector or watchlist change to main triggers a refresh. Other pushes build offline. To refresh manually, open **Actions → Filing Delta · Collect, check and publish → Run workflow**, select **main** and enable **Refresh the configured SEC company watchlist before publishing**.

On a successful refresh, names, tickers, selected financial concepts, filing links, counts and filters populate automatically from SEC data. Earlier captures retain their original company coverage. Optional search aliases such as RBC and Google live in web/directory.mjs. They do not change filing identities.

A new company must have usable SEC Submissions and Company Facts data for this tool's selected concepts and periods. A Canadian listing alone does not establish that SEC data exists. A bad CIK, failed response or company with no usable selected facts stops the refresh and preserves the last good published capture; the failed Actions step identifies the problem. Larger lists increase collection time and published snapshot size.

## Privacy and browser behavior

Typed searches and filters run locally. Opening a company downloads its saved records from the site. A shareable link includes its public CIK and collection date, so the host can see those on a page request. No API key, financial account, pasted query or uploaded file is requested. No preferences are stored. CSV and JSON exports are browser downloads. Source links go to the SEC. The shared CoolCode visit-counter script records aggregate tool opens, not searches or financial selections.

## Develop and verify

Python standard library and browser ES modules; no npm install or build framework needed.

```sh
python3 scripts/collect.py          # explicit network refresh, optional
python3 scripts/validate_data.py    # offline
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py            # offline; outputs dist/
```

CI installs the test-only Playwright dependency from `tests/browser-requirements.txt` and runs `python3 tests/browser_smoke.py` at a project subpath. Tests cover exact period grouping, differing values, ambiguous contexts, currency/duration isolation, zero and negative baselines, source links, safe CSV, collection validation, browser filtering, downloads and mobile width.

`web/` contains the application; `data/` contains dated facts; `scripts/` contains collection/build/validation; `tests/` contains checks. No CNAME is used. The account Pages site supplies the CoolCode domain.

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [pages.yml](.github/workflows/pages.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/filingdelta/actions) with the [published freshness data](https://coolcode.ca/filingdelta/data/index.json).
<!-- /schedule-reliability -->
