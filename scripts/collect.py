#!/usr/bin/env python3
"""Collect an identified SEC sample. Never replace good data on failure."""
from http.client import IncompleteRead
import gzip
import hashlib
from urllib.error import HTTPError, URLError
import json
import math
import os
from pathlib import Path
import re
import time
from datetime import datetime, timezone
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
USER_AGENT = os.environ.get("SEC_USER_AGENT", "CoolCode FilingDelta Jeffrey Dyer jeffdyer@gmail.com")
COMPANIES = [
    # Original six
    ("0001594805", "Canada", "Shopify"),
    ("0001000275", "Canada", "Royal Bank of Canada"),
    ("0001017413", "Canada", "Canadian Natural Resources"),
    ("0000320193", "United States", "Apple"),
    ("0000789019", "United States", "Microsoft"),
    ("0001018724", "United States", "Amazon"),

    # 12 additional Canadian companies
    ("0001070235", "Canada", "BlackBerry"),                       # BB
    ("0000718940", "Canada", "BCE"),                              # BCE
    ("0000927971", "Canada", "Bank of Montreal"),                 # BMO
    ("0000009631", "Canada", "Bank of Nova Scotia"),               # BNS
    ("0001045520", "Canada", "Canadian Imperial Bank of Commerce"),  # CM
    ("0000016868", "Canada", "Canadian National Railway"),        # CNR / CNI
    ("0001725964", "Canada", "Nutrien"),                          # NTR
    ("0001618756", "Canada", "Restaurant Brands International"),  # QSR
    ("0001097362", "Canada", "Sun Life Financial"),                # SLF
    ("0000311337", "Canada", "Suncor Energy"),                     # SU
    ("0000947263", "Canada", "Toronto-Dominion Bank"),             # TD
    ("0001323404", "Canada", "Wheaton Precious Metals"),           # WPM

    # Eight additional U.S. companies
    ("0000796343", "United States", "Adobe"),                     # ADBE
    ("0000012927", "United States", "Boeing"),                     # BA
    ("0000858877", "United States", "Cisco Systems"),              # CSCO
    ("0001744489", "United States", "Walt Disney"),                # DIS
    ("0001652044", "United States", "Alphabet"),                   # GOOG / GOOGL
    ("0001326801", "United States", "Meta Platforms"),             # META
    ("0000077476", "United States", "PepsiCo"),                    # PEP
    ("0000804328", "United States", "Qualcomm"),                   # QCOM
    # Additional SEC filers
    ("0001086888", "Canada", "Manulife Financial"),  # MFC
    ("0000016875", "Canada", "Canadian Pacific Kansas City"),  # CP
    ("0000895728", "Canada", "Enbridge"),  # ENB
    ("0001232384", "Canada", "TC Energy"),  # TRP
    ("0001475260", "Canada", "Cenovus Energy"),  # CVE
    ("0000049938", "Canada", "Imperial Oil"),  # IMO
    ("0001666175", "Canada", "Fortis"),  # FTS
    ("0001174169", "Canada", "Algonquin Power & Utilities"),  # AQN
    ("0000868675", "Canada", "TELUS"),  # TU
    ("0000733099", "Canada", "Rogers Communications"),  # RCI
    ("0001002638", "Canada", "OpenText"),  # OTEX
    ("0001075124", "Canada", "Thomson Reuters"),  # TRI
    ("0001061574", "Canada", "CGI"),  # GIB
    ("0001748797", "Canada", "BRP"),  # DOO
    ("0001937926", "Canada", "Brookfield Asset Management"),  # BAM
    ("0001001085", "Canada", "Brookfield Corporation"),  # BN
    ("0001756607", "Canada", "Equinox Gold"),  # EQX
    ("0000002809", "Canada", "Agnico Eagle Mines"),  # AEM
    ("0000756894", "Canada", "Barrick Mining"),  # B
    ("0000701818", "Canada", "Kinross Gold"),  # KGC
    ("0001178819", "Canada", "Alamos Gold"),  # AGI
    ("0001456346", "Canada", "Franco-Nevada"),  # FNV
    ("0000771992", "Canada", "Pan American Silver"),  # PAAS
    ("0000886986", "Canada", "Teck Resources"),  # TECK
    ("0001322422", "Canada", "Hudbay Minerals"),  # HBM
    ("0000749098", "Canada", "Magna International"),  # MGA
    ("0001061894", "Canada", "Gildan Activewear"),  # GIL
    ("0000913353", "Canada", "Colliers"),  # CIGI
    ("0001823306", "Canada", "Lightspeed Commerce"),  # LSPD
    ("0001829959", "Canada", "Docebo"),  # DCBO
    ("0001397187", "Canada", "lululemon"),  # LULU
    ("0001690511", "Canada", "Canada Goose"),  # GOOS
    ("0001402388", "Canada", "West Fraser Timber"),  # WFG
    ("0001173382", "Canada", "CAE"),  # CAE
    ("0001588823", "Canada", "TFI International"),  # TFII
    ("0001131383", "Canada", "Stantec"),  # STN
    ("0000885590", "Canada", "Bausch Health"),  # BHC
    ("0001279495", "Canada", "Baytex Energy"),  # BTE
    ("0001683541", "Canada", "Aurora Cannabis"),  # ACB
    ("0001737927", "Canada", "Canopy Growth"),  # CGC
    ("0001030894", "Canada", "Celestica"),  # CLS
    ("0001067983", "United States", "Berkshire Hathaway"),  # BRK-B
    ("0001045810", "United States", "NVIDIA"),  # NVDA
    ("0001318605", "United States", "Tesla"),  # TSLA
    ("0000002488", "United States", "Advanced Micro Devices"),  # AMD
    ("0000050863", "United States", "Intel"),  # INTC
    ("0000051143", "United States", "IBM"),  # IBM
    ("0001341439", "United States", "Oracle"),  # ORCL
    ("0001108524", "United States", "Salesforce"),  # CRM
    ("0001065280", "United States", "Netflix"),  # NFLX
    ("0001543151", "United States", "Uber"),  # UBER
    ("0001559720", "United States", "Airbnb"),  # ABNB
    ("0001633917", "United States", "PayPal"),  # PYPL
    ("0001403161", "United States", "Visa"),  # V
    ("0001141391", "United States", "Mastercard"),  # MA
    ("0000019617", "United States", "JPMorgan Chase"),  # JPM
    ("0000070858", "United States", "Bank of America"),  # BAC
    ("0000886982", "United States", "Goldman Sachs"),  # GS
    ("0000004962", "United States", "American Express"),  # AXP
    ("0000021344", "United States", "Coca-Cola"),  # KO
    ("0000063908", "United States", "McDonald’s"),  # MCD
    ("0000829224", "United States", "Starbucks"),  # SBUX
    ("0000104169", "United States", "Walmart"),  # WMT
    ("0000909832", "United States", "Costco"),  # COST
    ("0000354950", "United States", "Home Depot"),  # HD
    ("0000320187", "United States", "Nike"),  # NKE
    ("0000037996", "United States", "Ford"),  # F
    ("0001467858", "United States", "General Motors"),  # GM
    ("0000018230", "United States", "Caterpillar"),  # CAT
    ("0000093410", "United States", "Chevron"),  # CVX
    ("0000078003", "United States", "Pfizer"),  # PFE
    ("0000200406", "United States", "Johnson & Johnson"),  # JNJ
    ("0000059478", "United States", "Eli Lilly"),  # LLY
    ("0000080424", "United States", "Procter & Gamble"),  # PG
    ("0000732717", "United States", "AT&T"),  # T
    ("0000732712", "United States", "Verizon"),  # VZ
    ("0001571996", "United States", "Dell Technologies"),  # DELL
    ("0001730168", "United States", "Broadcom"),  # AVGO
    ("0000723125", "United States", "Micron Technology"),  # MU
    ("0000106040", "United States", "Western Digital"),  # WDC
    ("0001713445", "United States", "Reddit"),  # RDDT
]
CONCEPTS = {
    "us-gaap": {
        "RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
        "Assets", "Liabilities", "NetIncomeLoss", "CashAndCashEquivalentsAtCarryingValue",
        "StockholdersEquity", "LongTermDebtCurrent", "LongTermDebtNoncurrent",
    },
    "ifrs-full": {
        "Revenue", "Assets", "Liabilities", "ProfitLoss", "CashAndCashEquivalents",
        "Equity", "Borrowings", "InterestIncome", "InterestExpense",
    },
}
FORMS = {"10-K", "10-K/A", "10-Q", "10-Q/A", "20-F", "20-F/A", "40-F", "40-F/A", "6-K", "6-K/A", "8-K", "8-K/A"}
DATE = re.compile(r"\d{4}-\d{2}-\d{2}$")
ACCESSION = re.compile(r"\d{10}-\d{2}-\d{6}$")
MAX_PUBLISHED_CAPTURES = 90


def filing_url(cik, accession, document=None):
    base = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/"
    return base + (document if document else accession + "-index.html")


def normalize(cik, country, display_name, submissions, companyfacts, captured_at, sources):
    if int(submissions["cik"]) != int(cik) or int(companyfacts["cik"]) != int(cik):
        raise ValueError("SEC CIK mismatch")
    recent = submissions["filings"]["recent"]
    keys = ["accessionNumber", "filingDate", "reportDate", "form", "primaryDocument"]
    count = len(recent["accessionNumber"])
    if any(len(recent[key]) != count for key in keys):
        raise ValueError("SEC submission columns have different lengths")
    filings = []
    for i in range(count):
        if recent["form"][i] not in FORMS:
            continue
        accn = recent["accessionNumber"][i]
        if not ACCESSION.fullmatch(accn) or not DATE.fullmatch(recent["filingDate"][i]):
            raise ValueError("Invalid accession or filing date")
        document = recent["primaryDocument"][i]
        if document.startswith(("/", ".")) or ":" in document:
            raise ValueError("Unexpected filing document path")
        filings.append({
            "accession": accn, "filed": recent["filingDate"][i], "period": recent["reportDate"][i],
            "form": recent["form"][i], "document": document,
            "url": filing_url(cik, accn, document),
        })
    metrics = []
    for taxonomy, concepts in CONCEPTS.items():
        for concept in sorted(concepts):
            raw = companyfacts.get("facts", {}).get(taxonomy, {}).get(concept)
            if not raw:
                continue
            records = []
            for unit, points in raw.get("units", {}).items():
                # These selected concepts are monetary. Keep currencies separate.
                if not re.fullmatch(r"[A-Z]{3}", unit):
                    continue
                for point in points:
                    end, accn, value = point.get("end", ""), point.get("accn", ""), point.get("val")
                    if end < "2018-01-01" or point.get("form") not in FORMS:
                        continue
                    if not DATE.fullmatch(end) or not ACCESSION.fullmatch(accn) or not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value):
                        raise ValueError("Malformed selected SEC fact")
                    if point.get("start") and (not DATE.fullmatch(point["start"]) or point["start"] > end):
                        raise ValueError("Malformed period start")
                    if not DATE.fullmatch(point.get("filed", "")):
                        raise ValueError("Malformed filing date")
                    records.append({
                        "start": point.get("start"), "end": end, "value": value, "unit": unit,
                        "filed": point.get("filed"), "accession": accn, "form": point["form"],
                        "fiscalYear": point.get("fy"), "fiscalPeriod": point.get("fp"),
                        "frame": point.get("frame"), "url": filing_url(cik, accn),
                    })
            if records:
                metrics.append({"id": f"{taxonomy}:{concept}", "label": raw.get("label") or concept,
                                "description": raw.get("description") or "", "facts": records})
    if not metrics or not filings:
        raise ValueError(f"No usable facts/filings for {display_name}")
    return {"cik": cik, "name": submissions["name"], "displayName": display_name, "country": country,
            "tickers": submissions.get("tickers", []), "exchanges": submissions.get("exchanges", []),
            "fiscalYearEnd": submissions.get("fiscalYearEnd"), "capturedAt": captured_at,
            "sources": sources, "filings": filings, "metrics": metrics}


def fetch(url):
    for attempt in range(3):
        try:
            return fetch_once(url)
        except (HTTPError, URLError, TimeoutError, ConnectionError, IncompleteRead) as error:
            if attempt == 2 or (isinstance(error, HTTPError) and error.code not in (500, 502, 503, 504)):
                raise
            delay = 5 * (2 ** attempt)
            if isinstance(error, HTTPError) and error.headers.get("Retry-After"):
                value = error.headers["Retry-After"]
                if not value.isdecimal() or int(value) > 120:
                    raise
                delay = max(delay, int(value))
            print(f"Transient SEC error {error}. Retrying in {delay}s", flush=True)
            time.sleep(delay)


def fetch_once(url):
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=90) as response:
        content = response.read(40_000_001)
        expected = response.headers.get("Content-Length")
        if expected and len(content) < min(int(expected), 40_000_001):
            raise IncompleteRead(content, int(expected) - len(content))
        if len(content) > 40_000_000:
            raise ValueError("SEC response exceeded the collection size limit")
    return json.loads(content), {"url": url, "sha256": hashlib.sha256(content).hexdigest(), "bytes": len(content)}


def validate_companies(companies):
    """Reject configuration mistakes before making source requests."""
    if not isinstance(companies, (list, tuple)) or not companies:
        raise ValueError("COMPANIES must contain at least one company")
    seen = set()
    for entry in companies:
        if not isinstance(entry, (list, tuple)) or len(entry) != 3:
            raise ValueError("Each company needs (CIK, country, display name)")
        cik, country, name = entry
        if not isinstance(cik, str) or not re.fullmatch(r"[0-9]{10}", cik) or int(cik) == 0:
            raise ValueError("Use a ten-digit SEC CIK string, including leading zeroes")
        if cik in seen:
            raise ValueError(f"Duplicate company CIK: {cik}")
        if not all(isinstance(value, str) and value.strip() for value in (country, name)):
            raise ValueError("Company country and display name cannot be empty")
        seen.add(cik)


def store_company(folder, company):
    """Share identical records across dates while retaining each pair of SEC receipts."""
    details = {k: v for k, v in company.items() if k not in ("capturedAt", "sources")}
    raw = json.dumps(details, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    # Binary extension avoids a host treating the gzip container as HTTP content encoding.
    payload = gzip.compress(raw, compresslevel=6, mtime=0)
    digest = hashlib.sha256(payload).hexdigest()
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / (digest + ".bin")
    if not path.exists():
        path.write_bytes(payload)
    entry = {k: company[k] for k in ("cik", "displayName", "name", "country", "tickers", "sources")}
    return dict(entry, digest=digest, filingCount=len(company["filings"]))


def collect():
    validate_companies(COMPANIES)
    if "@" not in USER_AGENT or len(USER_AGENT) < 20:
        raise ValueError("SEC_USER_AGENT must identify the application and a contact email")
    now = datetime.now(timezone.utc).replace(microsecond=0)
    captured_at = now.isoformat().replace("+00:00", "Z")
    companies = []
    for cik, country, name in COMPANIES:
        print(f"Collecting {name}", flush=True)
        submissions, s_source = fetch(f"https://data.sec.gov/submissions/CIK{cik}.json")
        time.sleep(1)
        facts, f_source = fetch(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json")
        time.sleep(1)
        companies.append(normalize(cik, country, name, submissions, facts, captured_at, [s_source, f_source]))
    folder = ROOT / "data"
    folder.mkdir(exist_ok=True)
    records = folder / "companies"
    result = {"schemaVersion": 2, "capturedAt": captured_at, "periodsFrom": "2018-01-01",
              "companies": [store_company(records, company) for company in companies]}
    history = folder / "history"
    history.mkdir(exist_ok=True)
    filename = now.strftime("%Y-%m-%dT%H%M%SZ") + ".json"
    path = history / filename
    # Only publish after every response is validated; never overwrite an older capture.
    with path.open("x", encoding="utf-8") as output:
        json.dump(result, output, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        output.write("\n")
    all_captures = sorted((p.name for p in history.glob("*.json")), reverse=True)
    captures = all_captures[:MAX_PUBLISHED_CAPTURES]
    index = {"schemaVersion": 1, "latest": "history/" + filename,
             "captures": [{"path": "history/" + p, "label": p.replace(".json", "")} for p in captures]}
    temporary = folder / "index.next.json"
    temporary.write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
    temporary.replace(folder / "index.json")
    # Older committed captures remain available through git history, keeping Pages small.
    for old in all_captures[MAX_PUBLISHED_CAPTURES:]:
        (history / old).unlink()
    used = set()
    for name in captures:
        saved = json.loads((history / name).read_text())
        if saved["schemaVersion"] == 2:
            used.update(entry["digest"] for entry in saved["companies"])
    for record in records.glob("*.bin"):
        if record.stem not in used:
            record.unlink()
    print(f"Retained {path.relative_to(ROOT)} with {len(companies)} companies", flush=True)


if __name__ == "__main__":
    collect()
