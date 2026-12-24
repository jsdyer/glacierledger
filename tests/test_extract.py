from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from extract import extract, MEASURES, NOTES, package
from build import ROOT, dataset_metadata

GLACIER = dict(country="CA", short_name="A", names="Alex Glacier | Alt", id="0",
               latitude="51.3", longitude="-112.9")


def row(year, value):
    result = dict.fromkeys([*MEASURES, *NOTES], "")
    result.update(country="CA", glacier_name="A", glacier_id="0", year=str(year), annual_balance=value)
    return result


class ExtractTests(unittest.TestCase):
    def test_blank_annual_zero_other_country_and_ordering(self):
        records = [row(1991, "-1.02"), row(1990, "0"), row(1993, ""),
                   dict(row(1991, "3.5"), country="US")]
        data = extract([GLACIER], records)
        self.assertEqual(data["canadianRows"], 3)
        self.assertEqual(data["blankAnnual"], 1)
        self.assertEqual(data["sites"][0]["name"], "Alex Glacier")
        self.assertEqual(data["sites"][0]["records"][1990]["annual_balance"], 0)
        self.assertEqual(data, extract([GLACIER], reversed(records)))

    def test_fail_closed_on_unmatched_duplicate_nan_or_sentinel(self):
        for invalid in [[row(2000, "1"), row(2000, "1")], [row(2000, "nan")],
                        [row(2000, "-9999")], [dict(row(2000, "2"), glacier_id="2")],
                        [row(2000, "")]]:
            with self.assertRaises(ValueError):
                extract([GLACIER], invalid)

    def test_unreviewed_seasonal_precision_requires_a_new_conversion_review(self):
        for field in ("annual_balance", "winter_balance", "summer_balance"):
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "precision"):
                extract([GLACIER], [dict(row(2000, "1"), **{field: "0.0005"})])

    def test_incomplete_download_is_not_used(self):
        with TemporaryDirectory() as temp:
            source = Path(temp) / "partial.zip"
            source.write_bytes(b"PK")
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                package(source, {"sha256": "0" * 64})

    def test_reviewed_canadian_extract_fingerprint(self):
        # Reviewed against all 711 available rows in the pinned source ZIP.
        path = ROOT / "web/editions/2026-02-10.json"
        self.assertEqual(sha256(path.read_bytes()).hexdigest(),
                         "b478e9213a673803fa3abd8703f5fd875248bb22c2a74dcae31193acdecff21a")

    def test_real_edition_metadata_and_reproducible_counts(self):
        g = dataset_metadata(ROOT / "web")
        self.assertEqual(g[0]["@type"], "Dataset")
        self.assertTrue(all(item["@id"] in item["citation"] for item in g))
        config = json.loads((ROOT / "web/config.json").read_text())
        self.assertEqual(len(g), len(config["editions"]))


if __name__ == "__main__":
    unittest.main()
