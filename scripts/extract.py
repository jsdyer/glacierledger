"""Extract a checked, fixed Canadian subset from an unmodified WGMS FoG ZIP."""
import argparse
import csv
from datetime import date
from hashlib import sha256
from io import TextIOWrapper
import json
from math import isfinite
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
MEASURES = ("annual_balance", "annual_balance_unc", "winter_balance", "summer_balance")
NOTES = ("begin_date", "end_date", "time_system", "remarks", "agencies", "investigators", "references")


def number(text):
    value = float(text)
    if not isfinite(value) or abs(value) > 100:
        raise ValueError(f"Check value and units: {text}")
    return value


def extract(glaciers, rows):
    sites = {}
    for g in glaciers:
        if g["country"] != "CA":
            continue
        key = g["id"]
        lat, lon = float(g["latitude"]), float(g["longitude"])
        if not key.isdecimal() or key in sites or not -90 <= lat <= 90 or not -180 <= lon <= 180:
            raise ValueError("Check glacier identity and location")
        sites[key] = dict(id=key, name=g["names"].split("|")[0].strip() or g["short_name"],
                          short=g["short_name"], lat=lat, lon=lon, records={})
    seen = set()
    blank = 0
    for r in rows:
        if r["country"] != "CA":
            continue
        key, year = r["glacier_id"], int(r["year"])
        if key not in sites or sites[key]["short"] != r["glacier_name"] or not 1000 <= year <= 9999:
            raise ValueError("Missing or inconsistent glacier key")
        if (key, year) in seen:
            raise ValueError("Duplicate site and year")
        seen.add((key, year))
        if r["annual_balance"] == "":
            blank += 1
            continue
        obs = {field: number(r[field]) for field in MEASURES if r[field] != ""}
        if any(key in obs and round(obs[key], 3) != obs[key] for key in
               ("annual_balance", "winter_balance", "summer_balance")):
            raise ValueError("Review annual and seasonal precision before importing")
        obs.update({field: r[field] for field in NOTES if r[field]})
        sites[key]["records"][year] = obs
    populated = sorted((s for s in sites.values() if s["records"]), key=lambda s: s["name"])
    if not populated or sum(len(s["records"]) for s in populated) + blank != len(seen):
        raise ValueError("Incomplete Canadian extract")
    return dict(sites=populated, canadianRows=len(seen), blankAnnual=blank)


def read_table(z, name):
    with TextIOWrapper(z.open("data/" + name + ".csv"), encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f, strict=True)
        for row in reader:
            if None in row or None in row.values():
                raise ValueError("Incomplete CSV row")
            yield row


def package(source, edition):
    if sha256(source.read_bytes()).hexdigest() != edition["sha256"]:
        raise ValueError("ZIP differs from reviewed SHA-256")
    with zipfile.ZipFile(source) as z:
        p = json.loads(z.read("datapackage.json"))
        fields = next(r["schema"]["fields"] for r in p["resources"] if r["name"] == "mass_balance")
        units = {f["name"]: f.get("units") for f in fields}
        if p["version"] != edition["date"] or any(units.get(k) != "m w.e." for k in MEASURES):
            raise ValueError("Unexpected WGMS version or units")
        if not p["id"].startswith("https://doi.org/10.5904/") or p["id"] not in p["citation"]:
            raise ValueError("Check DOI and credit")
        content = extract(read_table(z, "glacier"), read_table(z, "mass_balance"))
        content.update(edition, doi=p["id"], citation=p["citation"], terms=p["usageTerms"], units="m w.e.")
        return content


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--edition")
    args = parser.parse_args()
    configs = json.loads((ROOT / "web/config.json").read_text())["editions"]
    edition = next(c for c in configs if c["date"] == args.edition) if args.edition else configs[0]
    content = package(args.source, edition)
    target = ROOT / "web/editions" / (date.fromisoformat(edition["date"]).isoformat() + ".json")
    target.parent.mkdir(exist_ok=True)
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(content, sort_keys=True, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(target)
    print(target, len(content["sites"]), "sites,", content["canadianRows"] - content["blankAnnual"], "annual balances")


if __name__ == "__main__":
    main()
