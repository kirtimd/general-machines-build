#!/usr/bin/env python3
"""Re-download the legal sources cited in research/*.md, verify them, and
re-extract their text so the line numbers (Lnnn) cited in the docs line up.

Usage (from the repo root):
    pip install pymupdf==2.2
    python3 -I research/fetch_sources.py

The PDFs and extracted text land in research/sources/. The Royal Gazette copy
is committed to the repo; the ASA copies are not (see sources/MANIFEST.md) and
are fetched here. A SHA-256 mismatch means the publisher changed the file, so
cited line numbers may no longer match: the script stops instead of
overwriting.
"""
import hashlib
import pathlib
import re
import sys
import urllib.request

import pymupdf  # PyMuPDF; the extraction was done with pymupdf 2.2

SOURCES = pathlib.Path(__file__).resolve().parent / "sources"

# name, url, sha256, strip_blank_lines
FILES = [
    ("bkk-comprehensive-plan-2556_royal-gazette",
     "https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf",
     "2c7d597c97aed67c4ef82d500ad06a4997a278b7ea695d8d4bf1a7166d89e56d", False),
    ("mr33-2535_asa-consolidated",
     "https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf",
     "2eba308ef7a92b745eb2c753ccdfb2ed32b2083f27da027786454cb103c7d47b", False),
    ("mr55-2543_asa-consolidated",
     "https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf",
     "0ad89f2d5527339bd911ef67d16a68c88270ccec3f5810ff9cea524c467f8ddb", False),
    ("bkk-building-control-ordinance-2544_asa",
     "https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf",
     "00c093149488d5c36e9c772a3d22342d20f7caa2af9aa4a44505c4007cb46df5", True),
]


def extract(pdf: pathlib.Path, strip_blank: bool) -> str:
    """Page text in page order, joined with nothing in between.

    The ordinance text also had its whitespace-only lines removed (equivalent
    of `grep -v "^ *$"`), so its line numbers are counted without them.
    """
    text = "".join(page.get_text() for page in pymupdf.open(pdf))
    if strip_blank:
        lines = text.split("\n")
        text = "\n".join(l for l in lines if not re.fullmatch(r" *", l)) + "\n"
    return text


def main() -> int:
    SOURCES.mkdir(exist_ok=True)
    for name, url, sha, strip_blank in FILES:
        pdf = SOURCES / f"{name}.pdf"
        if not pdf.exists():
            print(f"downloading {url}")
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            pdf.write_bytes(urllib.request.urlopen(req, timeout=60).read())
        got = hashlib.sha256(pdf.read_bytes()).hexdigest()
        if got != sha:
            print(f"SHA-256 MISMATCH for {pdf.name}: expected {sha}, got {got}.\n"
                  "The publisher changed the file; cited line numbers may differ.")
            return 1
        (SOURCES / f"{name}.txt").write_text(extract(pdf, strip_blank))
        print(f"ok {name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
