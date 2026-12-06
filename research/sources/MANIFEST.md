# Source manifest

These are the legal texts cited in `research/*.md`. Citations take the form `Lnnn`: line numbers in the extracted `.txt` files listed here.

All retrieved **2026-12-06**. Extraction used PyMuPDF (`pymupdf==2.2`): the text of each page, in page order, joined with nothing in between. For the ordinance, whitespace-only lines were also removed. To reproduce everything, including the hash check, run:

```
pip install pymupdf==2.2
python3 -I research/fetch_sources.py
```

| File (in this folder) | What it is | Retrieved from | SHA-256 of PDF | In git? |
|---|---|---|---|---|
| `bkk-comprehensive-plan-2556_royal-gazette.pdf` / `.txt` | กฎกระทรวงให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. 2556: Royal Gazette vol. 130, part 41 ก, 16 May 2013 (gazette scan, 46 pages) | https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf | `2c7d597c97aed67c4ef82d500ad06a4997a278b7ea695d8d4bf1a7166d89e56d` | **Yes** |
| `mr33-2535_asa-consolidated.pdf` / `.txt` | กฎกระทรวง ฉบับที่ 33 (พ.ศ. 2535): ASA consolidation with amendments to MR 69 (2564) | https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf | `2eba308ef7a92b745eb2c753ccdfb2ed32b2083f27da027786454cb103c7d47b` | No: fetch with the script |
| `mr55-2543_asa-consolidated.pdf` / `.txt` | กฎกระทรวง ฉบับที่ 55 (พ.ศ. 2543): ASA consolidation with amendments to MR 68 (2563) | https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf | `0ad89f2d5527339bd911ef67d16a68c88270ccec3f5810ff9cea524c467f8ddb` | No: fetch with the script |
| `bkk-building-control-ordinance-2544_asa.pdf` / `.txt` | ข้อบัญญัติกรุงเทพมหานคร เรื่อง ควบคุมอาคาร พ.ศ. 2544: ASA copy | https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf | `00c093149488d5c36e9c772a3d22342d20f7caa2af9aa4a44505c4007cb46df5` | No: fetch with the script |

## Why some files are committed and others aren't
- **Royal Gazette copy (committed):** it's the official publication of a ministerial regulation. As we understand the Thai Copyright Act B.E. 2537 s.7, legislation and regulations are not copyright works. This is not a legal opinion.
- **ASA copies (not committed):** the law in them is public, but these consolidations, with their layout and amendment footnotes, were compiled by ASA (สมาคมสถาปนิกสยามฯ, the Association of Siamese Architects), a private association. We link to them and verify them by hash instead of redistributing them.
- **Not used and not stored:** the KNS.MAP zoning GeoJSON (no licence; see `research/assumptions.md` A5). It is fetched at build time, not committed.

## Known quirks
- The ASA PDFs use fonts whose Thai tone marks and vowels extract as stray ASCII, e.g. `ที+` for `ที่` and `3` for `้`. The text is still readable and greppable. Compare against the PDF when in doubt.
- If an ASA link breaks or its hash changes, use the Royal Gazette originals, searchable at https://ratchakitcha.soc.go.th: MR 33 (2535), MR 55 (2543) and their amending regulations, and the Bangkok ordinance (2544). The clause numbers cited in the docs stay valid; only the `Lnnn` line numbers would change.
