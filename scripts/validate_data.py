"""Validate published captures without network access."""
import gzip
import hashlib
import json
import math
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


def validate(root=ROOT):
    data = root / "data"
    index = json.loads((data / "index.json").read_text())
    paths = [capture["path"] for capture in index["captures"]]
    if not paths or index["latest"] not in paths or len(paths) != len(set(paths)):
        raise ValueError("Invalid capture index")
    checked = {}
    for path in paths:
        if not re.fullmatch(r"history/[0-9TZ-]+\.json", path):
            raise ValueError("Unexpected capture path")
        capture = json.loads((data / path).read_text())
        companies = capture.get("companies")
        if capture.get("schemaVersion") not in (1, 2) or not isinstance(companies, list) or not companies:
            raise ValueError("Capture requires a nonempty company list")
        # A historical capture keeps its original coverage even when the watchlist changes.
        seen = set()
        for company in companies:
            cik = company.get("cik")
            if not isinstance(cik, str) or not re.fullmatch(r"[0-9]{10}", cik) or int(cik) == 0 or cik in seen:
                raise ValueError("Capture requires unique ten-digit company CIKs")
            seen.add(cik)
            for source in company["sources"]:
                if not source["url"].startswith("https://data.sec.gov/") or not re.fullmatch(r"[a-f0-9]{64}", source["sha256"]):
                    raise ValueError("Invalid source receipt")
            if capture["schemaVersion"] == 2:
                digest = company["digest"]
                if not re.fullmatch(r"[a-f0-9]{64}", digest) or not capture["capturedAt"] or len(company["sources"]) != 2:
                    raise ValueError("Invalid company reference")
                identity = tuple(company[k] for k in ("cik", "name", "displayName", "country", "tickers", "filingCount"))
                if digest in checked:
                    if identity != checked[digest]:
                        raise ValueError("Incorrect directory entry")
                    continue
                payload = (data / "companies" / (digest + ".bin")).read_bytes()
                if hashlib.sha256(payload).hexdigest() != digest:
                    raise ValueError("Company checksum mismatch")
                company = json.loads(gzip.decompress(payload))
                if identity != tuple(company[k] for k in ("cik", "name", "displayName", "country", "tickers")) + (len(company["filings"]),):
                    raise ValueError("Incorrect directory entry")
                checked[digest] = identity
            elif not company["capturedAt"]:
                raise ValueError("Missing collection date")
            if not company["filings"] or not company["metrics"]:
                raise ValueError("Empty company record")
            for metric in company["metrics"]:
                for fact in metric["facts"]:
                    if not isinstance(fact["value"], (int, float)) or isinstance(fact["value"], bool) or not math.isfinite(fact["value"]):
                        raise ValueError("Invalid fact value")
                    if not fact["filed"] or not fact["url"].startswith("https://www.sec.gov/Archives/edgar/data/"):
                        raise ValueError("Missing fact evidence")
    return len(paths)


if __name__ == "__main__":
    print(f"Validated {validate()} retained SEC capture(s)")
