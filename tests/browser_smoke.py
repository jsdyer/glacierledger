"""Exercise the built Glacier Ledger on a nested project URL, without contacting the hub."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import threading
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_page(browser, host, width):
    page = browser.new_page(viewport={"width": width, "height": 900})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/assets/tool-metrics.js", lambda route: route.fulfill(status=200, body=""))
    page.goto(host)
    page.wait_for_selector("#explorer")
    assert "52 sites" in page.inner_text("#scope").lower()
    assert "2026-02-10" in page.inner_text("#coverage")
    assert "711 annual values" in page.inner_text("#coverage")
    assert "−2.760 m w.e." in page.inner_text("#snapshot")
    assert "Estimated" in page.inner_text("#snapshot")
    assert page.locator(".gain").count() == 8
    assert page.locator(".loss").count() == 52
    assert page.locator("#site").bounding_box()["y"] < 800
    assert page.locator(".plot").bounding_box()["y"] < 800
    assert page.locator(".archive").first.get_attribute("href").endswith("DOI-WGMS-FoG-2026-02-10.zip")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.screenshot(path=ROOT / "browser-checks" / f"peyto-{width}.png", full_page=True)

    assert "2,760 litres" in page.inner_text("#snapshot")
    assert page.locator("#seasons").is_hidden()
    page.locator("#reveal").press("Enter")
    assert page.get_attribute("#reveal", "aria-expanded") == "true"
    assert "1,240 litres" in page.inner_text("#winter-gain")
    assert "gain of 150 L/m²" in page.inner_text("#summer-bars")
    assert "loss of 560 L/m²" in page.inner_text("#summer-bars")
    assert "710 L/m²" in page.inner_text("#season-reading")
    assert "1966 and 1982" in page.inner_text("#derived")
    assert page.locator("#pair option").count() == 64
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.locator("#winters").screenshot(path=ROOT / "browser-checks" / f"seasons-{width}.png")
    page.click("#next-pair")
    assert page.input_value("#pair") != "57-1966-1982"
    page.select_option("#pair", "3690-1965-1994")
    assert "Melville Island" in page.inner_text("#winter-caption")
    assert page.url.endswith("#winters-3690-1965-1994")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.reload()
    page.wait_for_selector("#seasons")
    assert page.input_value("#pair") == "3690-1965-1994"
    page.select_option("#pair", "57-1966-1982")
    page.click("#pair-copy")
    page.wait_for_selector("#pair-message:not(:empty)")
    if page.is_visible("#pair-message input"):
        assert page.input_value("#pair-message input").endswith("?site=57&year=1966&edition=2026-02-10#winters-57-1966-1982")
    else:
        assert "copied" in page.inner_text("#pair-message")
    page.get_by_role("link", name="Check the 1982 record").click()
    page.wait_for_selector("#explorer")
    assert "1982" in page.inner_text("#evidence-title")
    assert "−1.800 m w.e." in page.inner_text("#credits")
    assert "calculated from reported" in page.inner_text("#credits")
    assert "560 litres" in page.inner_text("#snapshot")
    page.goto(host + "?site=57&year=2022")
    page.wait_for_selector("#explorer")
    assert "do not add up" in page.inner_text("#snapshot")
    assert "848 litres" in page.inner_text("#snapshot")

    page.locator(".touch").nth(34).click()
    assert page.inner_text("#selected") == "2000"
    assert "+0.810" in page.inner_text("#snapshot")
    page.locator("#year").press("ArrowRight")
    assert page.inner_text("#selected") == "2001"
    page.locator("#previous").click()
    assert page.inner_text("#selected") == "2000"

    page.select_option("#compare", "41")
    assert page.locator(".plot").count() == 2
    assert "59 of 61" in page.inner_text("#span-note")
    assert "−0.795" in page.inner_text("#stats")
    assert "−1.024" in page.inner_text("#stats")
    page.select_option("#from", "2014")
    page.select_option("#to", "2014")
    assert "No shared annual" in page.inner_text("#span-note")
    assert page.is_disabled("#year")
    page.select_option("#compare", "45")
    assert page.input_value("#from") == page.input_value("#to") == "2014"
    page.select_option("#compare", "41")
    assert page.locator(".blank").count() == 1
    assert "No annual value" in page.inner_text("#snapshot")
    assert "litres" not in page.locator("#snapshot article").nth(1).inner_text()
    with page.expect_download() as downloaded:
        page.locator("#download").click()
    with downloaded.value.path().open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 2
    assert [r["used_in_summary"] for r in rows] == ["no", "no"]
    assert rows[1]["glacier_id"] == "41" and rows[1]["annual_balance_m_we"] == ""
    assert all("10.5904/wgms-fog-2026-02-10" in r["citation"] for r in rows)
    assert parse_qs(urlsplit(page.url).query)["from"] == ["2014"]
    page.reload()
    page.wait_for_selector("#explorer")
    assert page.is_disabled("#year")
    page.click("#reset")
    assert "59 of 61" in page.inner_text("#span-note")
    page.click("#line")
    page.locator('tr[data-year="2023"] a').click()
    assert "2023" in page.inner_text("#selected")
    assert "−3.721" in page.inner_text("#credits")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    page.goto(host + "?site=57&compare=41&year=2023")
    page.wait_for_selector("#explorer")
    assert page.inner_text("#snapshot").count("2023") == 2
    assert "−2.760" in page.inner_text("#snapshot") and "−3.721" in page.inner_text("#snapshot")
    page.screenshot(path=ROOT / "browser-checks" / f"compare-{width}.png", full_page=True)
    page.click("#network-title")
    assert page.locator("#network-rows tr").count() == 9
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.get_by_role("link", name="Compare Peyto Glacier with White Glacier").click()
    page.wait_for_selector("#explorer")
    assert page.input_value("#compare") == "0"
    assert page.inner_text("#selected") == "2023"

    page.goto(host + "?site=57&year=2000")
    page.wait_for_selector("#explorer")
    assert "+0.810" in page.inner_text("#snapshot")
    page.select_option("#site", "3998")
    assert page.is_disabled("#year")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.goto(host + "?site=57&year=2025")
    page.wait_for_selector("#explorer")
    assert "Preliminary" in page.inner_text("#snapshot")
    page.goto(host + "#winters-57-1966-2099")
    page.wait_for_selector("#explorer")
    assert "unavailable" in page.inner_text("#notice")
    assert page.locator("#seasons").is_hidden()
    page.goto(host + "?site=unknown&year=1931")
    page.wait_for_selector("#explorer")
    assert page.is_visible("#notice")
    assert not errors, errors
    page.close()


def main():
    (ROOT / "browser-checks").mkdir(exist_ok=True)
    with TemporaryDirectory() as tmp:
        shutil.copytree(ROOT / "dist", Path(tmp) / "glacierledger")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=tmp))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
                for width in (360, 1280):
                    check_page(browser, f"http://127.0.0.1:{server.server_port}/glacierledger/", width)
                browser.close()
            print("Browser checks passed for mobile and desktop.")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
