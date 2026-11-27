#!/usr/bin/env python3
"""
datacheck — offline validator and cleaner for SatuData Daerah uploads.

Spacefast cannot run Python, so the portal validates uploads in TypeScript (src/shared/table.ts).
This tool applies the same rules on a data steward's computer *before* uploading:

  python -I tools/datacheck.py data.csv              human-readable report (exit code 1 when blocking errors exist)
  python -I tools/datacheck.py data.csv --json       machine-readable report
  python -I tools/datacheck.py data.csv --clean out.csv   write a cleaned, comma-separated UTF-8 CSV
                                                          (trimmed cells, ISO dates, plain decimal numbers)

Rules: auto-detected delimiter (, ; tab), BOM stripped, empty rows dropped, null tokens (-, NA, n/a, null, …),
type inference per column (integer, decimal, year, date, month, text), Indonesian number notation (1.234,5),
limits (5,000 rows, 40 columns, 500 characters per cell), duplicate headers, ragged rows, duplicate rows, quality score.
Standard library only.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
import unicodedata
from datetime import date

MAX_ROWS = 5000
MAX_COLUMNS = 40
MAX_CELL_CHARS = 500
NULL_TOKENS = {"", "-", "--", "na", "n/a", "null", "nan", "tidak ada data"}

COMMA_DECIMAL = re.compile(r"^-?\d{1,3}(\.\d{3})*,\d+$|^-?\d+,\d+$")
EN_THOUSANDS_ONLY = re.compile(r"^-?\d{1,3}(,\d{3})+$")
ISO_DATE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
DMY_DATE = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d{4})$")
ISO_MONTH = re.compile(r"^(\d{4})-(\d{2})$")


def is_null(cell: str) -> bool:
    return cell.strip().lower() in NULL_TOKENS


def detect_delimiter(text: str) -> str:
    first = text.splitlines()[0] if text else ""
    counts = {d: _count_outside_quotes(first, d) for d in (",", ";", "\t")}
    best = max(counts, key=lambda d: counts[d])
    return best if counts[best] > 0 else ","


def _count_outside_quotes(line: str, delimiter: str) -> int:
    in_quotes, n = False, 0
    for ch in line:
        if ch == '"':
            in_quotes = not in_quotes
        elif ch == delimiter and not in_quotes:
            n += 1
    return n


def parse_csv(text: str) -> list[list[str]]:
    text = text.lstrip("﻿")
    if not text:
        return []
    return [row for row in csv.reader(io.StringIO(text, newline=""), delimiter=detect_delimiter(text))]


def parse_number(raw: str, locale: str) -> float | None:
    s = re.sub(r"\s", "", raw)
    if locale == "id":
        if re.match(r"^-?\d{1,3}(\.\d{3})+(,\d+)?$", s) or re.match(r"^-?\d+(,\d+)?$", s):
            return float(s.replace(".", "").replace(",", "."))
        return None
    if re.match(r"^-?\d+(\.\d+)?$", s):
        return float(s)
    if re.match(r"^-?\d{1,3}(,\d{3})+(\.\d+)?$", s):
        return float(s.replace(",", ""))
    return None


def parse_date(s: str) -> str | None:
    m = ISO_DATE.match(s)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        m = DMY_DATE.match(s)
        if not m:
            return None
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
    try:
        return date(y, mo, d).isoformat()
    except ValueError:
        return None


def parse_month(s: str) -> str | None:
    m = ISO_MONTH.match(s)
    return s if m and 1 <= int(m.group(2)) <= 12 else None


def column_key(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", ascii_name).strip("_") or "kolom"


def prefers_indonesian(cells: list[str]) -> bool:
    return any(COMMA_DECIMAL.match(re.sub(r"\s", "", c)) and not EN_THOUSANDS_ONLY.match(re.sub(r"\s", "", c)) for c in cells)


def looks_like_dotted_thousands(values: list[str]) -> bool:
    compact = [re.sub(r"\s", "", v) for v in values]
    dotted = [v for v in compact if "." in v]
    return bool(dotted) and all(re.match(r"^-?\d{1,3}(\.\d{3})+$", v) for v in dotted) and any(re.match(r"^-?\d{4,}$", v) for v in compact)


def js_round(x: float) -> int:
    """Round half up like JavaScript's Math.round (Python's round() uses banker's rounding)."""
    import math
    return math.floor(x + 0.5)


def infer_column(name: str, cells: list[str], prefer_id: bool) -> tuple[str, str, float]:
    values = [c.strip() for c in cells if not is_null(c)]
    if not values:
        return "text", "plain", 0.0
    if all(parse_date(v) for v in values):
        return "date", "plain", 0.0
    if all(parse_month(v) for v in values):
        return "month", "plain", 0.0
    order = ["id", "plain"] if prefer_id or prefers_indonesian(values) or looks_like_dotted_thousands(values) else ["plain", "id"]
    best = 0.0
    for locale in order:
        parsed = [n for n in (parse_number(v, locale) for v in values) if n is not None]
        if len(parsed) == len(values):
            ints = all(float(n).is_integer() for n in parsed)
            looks_year = bool(re.search(r"tahun|year", name, re.I)) and ints and all(1900 <= n <= 2100 for n in parsed)
            return ("year" if looks_year else "integer" if ints else "decimal"), locale, 0.0
        best = max(best, len(parsed) / len(values))
    return "text", "plain", best


def convert(cell: str, col_type: str, locale: str):
    if is_null(cell):
        return None
    v = cell.strip()
    if col_type in ("integer", "year"):
        n = parse_number(v, locale)
        return int(n) if n is not None else None
    if col_type == "decimal":
        return parse_number(v, locale)
    if col_type == "date":
        return parse_date(v)
    if col_type == "month":
        return parse_month(v)
    return re.sub(r"\s+", " ", v)


def analyze(grid: list[list[str]]) -> dict:
    errors: list[dict] = []
    warnings: list[dict] = []
    header = [re.sub(r"\s+", " ", h.strip()) for h in (grid[0] if grid else [])]
    result = {"columns": [], "rows": [], "errors": errors, "warnings": warnings,
              "stats": {"rowCount": 0, "columnCount": 0, "emptyRowsDropped": 0, "duplicateRows": 0, "nullCells": 0}, "quality": 0}
    if not header or all(h == "" for h in header):
        errors.append({"code": "no_header", "message": "Berkas kosong atau baris judul kolom tidak ditemukan."})
        return result
    while header and header[-1] == "":
        header.pop()
    if len(header) > MAX_COLUMNS:
        errors.append({"code": "too_many_columns", "message": f"Maksimal {MAX_COLUMNS} kolom (berkas berisi {len(header)})."})
    for i, h in enumerate(header):
        if not h:
            errors.append({"code": "empty_header", "message": f"Judul kolom ke-{i + 1} kosong."})
    keys = [column_key(h) for h in header]
    seen: dict[str, int] = {}
    for i, k in enumerate(keys):
        if k in seen:
            errors.append({"code": "duplicate_header", "message": f'Judul kolom "{header[i]}" sama dengan kolom ke-{seen[k] + 1}.', "column": header[i]})
        else:
            seen[k] = i

    body: list[list[str]] = []
    ragged: list[int] = []
    long_cells: list[int] = []
    empty_rows = 0
    for index, raw in enumerate(grid[1:], start=1):
        row = raw[: len(header)] if len(raw) > len(header) and all(c.strip() == "" for c in raw[len(header):]) else raw
        if all(c.strip() == "" for c in row):
            empty_rows += 1
            continue
        if len(row) != len(header):
            ragged.append(index)
        if any(len(c) > MAX_CELL_CHARS for c in row):
            long_cells.append(index)
        body.append(row)
    if ragged:
        errors.append({"code": "ragged_rows", "message": f"{len(ragged)} baris memiliki jumlah kolom berbeda dari judul ({len(header)}).", "rows": ragged[:10], "count": len(ragged)})
    if long_cells:
        errors.append({"code": "cell_too_long", "message": f"{len(long_cells)} baris berisi sel lebih dari {MAX_CELL_CHARS} karakter.", "rows": long_cells[:10], "count": len(long_cells)})
    if len(body) > MAX_ROWS:
        errors.append({"code": "too_many_rows", "message": f"Maksimal {MAX_ROWS} baris data (berkas berisi {len(body)})."})
    if not body:
        errors.append({"code": "no_rows", "message": "Tidak ada baris data di bawah judul kolom."})
    if empty_rows:
        warnings.append({"code": "empty_rows", "message": f"{empty_rows} baris kosong diabaikan.", "count": empty_rows})
    result["stats"].update({"rowCount": len(body), "columnCount": len(header), "emptyRowsDropped": empty_rows})
    if errors:
        return result

    prefer_id = prefers_indonesian([c for r in body for c in r])
    inferred = [infer_column(name, [r[c] if c < len(r) else "" for r in body], prefer_id) for c, name in enumerate(header)]
    rows = [[convert(cell, inferred[c][0], inferred[c][1]) for c, cell in enumerate(r)] for r in body]

    null_cells = 0
    for c, name in enumerate(header):
        col_type, locale, mixed = inferred[c]
        values = [r[c] for r in rows]
        non_null = [v for v in values if v is not None]
        nulls = len(values) - len(non_null)
        null_cells += nulls
        info = {"name": name, "key": keys[c], "type": col_type, "nulls": nulls, "distinct": len({str(v) for v in non_null})}
        if non_null and col_type != "text":
            info["min"], info["max"] = min(non_null), max(non_null)
        result["columns"].append(info)
        if mixed >= 0.8:
            warnings.append({"code": "mixed_types", "message": f'Kolom "{name}" sebagian besar angka tetapi berisi teks; diperlakukan sebagai teks.', "column": name})
        if nulls:
            warnings.append({"code": "nulls", "message": f'Kolom "{name}" memiliki {nulls} sel kosong.', "column": name, "count": nulls})
        if locale == "id" and col_type != "text" and any(re.search(r"[.,]", r[c] if c < len(r) else "") for r in body):
            warnings.append({"code": "locale_converted", "message": f'Angka pada kolom "{name}" ditulis dengan format Indonesia (1.234,5) dan sudah dikonversi.', "column": name})

    seen_rows: set[str] = set()
    duplicates: list[int] = []
    for i, r in enumerate(rows, start=1):
        sig = json.dumps(r)
        if sig in seen_rows:
            duplicates.append(i)
        seen_rows.add(sig)
    if duplicates:
        warnings.append({"code": "duplicate_rows", "message": f"{len(duplicates)} baris duplikat persis.", "rows": duplicates[:10], "count": len(duplicates)})

    total_cells = len(rows) * len(header) or 1
    quality = 100 - (null_cells / total_cells) * 100 * 0.6 - (len(duplicates) / (len(rows) or 1)) * 100 * 0.3 \
        - 5 * sum(1 for w in warnings if w["code"] == "mixed_types")
    result.update({"rows": rows, "quality": max(0, js_round(quality))})
    result["stats"].update({"duplicateRows": len(duplicates), "nullCells": null_cells})
    return result


def write_clean_csv(report: dict, path: str) -> None:
    with open(path, "w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow([c["name"] for c in report["columns"]])
        for row in report["rows"]:
            writer.writerow(["" if v is None else v for v in row])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate and clean a CSV for SatuData Daerah.")
    parser.add_argument("file", help="CSV file (UTF-8; comma, semicolon or tab separated)")
    parser.add_argument("--json", action="store_true", help="print the report as JSON")
    parser.add_argument("--clean", metavar="OUT", help="write a cleaned CSV to OUT (only when there are no errors)")
    args = parser.parse_args(argv)

    with open(args.file, "r", encoding="utf-8-sig", newline="") as fh:
        report = analyze(parse_csv(fh.read()))

    summary = {k: v for k, v in report.items() if k != "rows"}
    if args.json:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    else:
        s = report["stats"]
        print(f"Berkas   : {args.file}")
        print(f"Baris    : {s['rowCount']}  Kolom: {s['columnCount']}  Kualitas: {report['quality']}/100")
        for col in report["columns"]:
            print(f"  - {col['name']:<30} {col['type']:<8} kosong={col['nulls']}")
        for e in report["errors"]:
            print(f"GALAT    : {e['message']}")
        for w in report["warnings"]:
            print(f"PERINGATAN: {w['message']}")
    if args.clean and not report["errors"]:
        write_clean_csv(report, args.clean)
        if not args.json:
            print(f"CSV bersih ditulis ke {args.clean}")
    return 1 if report["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
