"""Unit tests for tools/datacheck.py — run: python -I -m unittest discover -s tools -v"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import datacheck as dc  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class ParsingTests(unittest.TestCase):
    def test_quotes_bom_and_semicolon(self):
        rows = dc.parse_csv('﻿a;b\n"x;y";"say ""hi"""\n')
        self.assertEqual(rows, [["a", "b"], ["x;y", 'say "hi"']])

    def test_numbers(self):
        self.assertEqual(dc.parse_number("1.234,5", "id"), 1234.5)
        self.assertEqual(dc.parse_number("1,234.5", "plain"), 1234.5)
        self.assertIsNone(dc.parse_number("abc", "plain"))

    def test_dates(self):
        self.assertEqual(dc.parse_date("31/12/2024"), "2024-12-31")
        self.assertIsNone(dc.parse_date("2025-02-30"))

    def test_keys(self):
        self.assertEqual(dc.column_key("Jumlah Penduduk (jiwa)"), "jumlah_penduduk_jiwa")


class AnalysisTests(unittest.TestCase):
    def test_types_and_conversion(self):
        r = dc.analyze(dc.parse_csv("Kecamatan;Tahun;Jumlah;Rasio\nSukamaju;2024;1.250;12,5\nMekarsari;2025;980;-\n"))
        self.assertEqual(r["errors"], [])
        self.assertEqual([c["type"] for c in r["columns"]], ["text", "year", "integer", "decimal"])
        self.assertEqual(r["rows"], [["Sukamaju", 2024, 1250, 12.5], ["Mekarsari", 2025, 980, None]])

    def test_blocking_errors(self):
        codes = {e["code"] for e in dc.analyze(dc.parse_csv("a,b,b\n1,2,3\n4,5\n"))["errors"]}
        self.assertTrue({"duplicate_header", "ragged_rows"} <= codes)

    def test_duplicates_warning(self):
        r = dc.analyze(dc.parse_csv("x,y\na,1\na,1\n"))
        self.assertIn("duplicate_rows", {w["code"] for w in r["warnings"]})


class CliTests(unittest.TestCase):
    def run_cli(self, *args):
        return subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "datacheck.py"), *args], capture_output=True, text=True, encoding="utf-8")

    def test_exit_codes_and_json(self):
        ok = self.run_cli(os.path.join(ROOT, "samples", "posyandu-format-indonesia.csv"), "--json")
        self.assertEqual(ok.returncode, 0)
        self.assertEqual(json.loads(ok.stdout)["stats"]["rowCount"], 4)
        bad = self.run_cli(os.path.join(ROOT, "samples", "contoh-galat.csv"))
        self.assertEqual(bad.returncode, 1)

    def test_clean_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "clean.csv")
            self.run_cli(os.path.join(ROOT, "samples", "posyandu-format-indonesia.csv"), "--clean", out)
            with open(out, encoding="utf-8") as fh:
                lines = fh.read().splitlines()
        self.assertEqual(lines[0], "Kecamatan,Tahun,Posyandu Aktif,Rasio Kader")
        self.assertEqual(lines[1], "Sukamaju,2024,34,0.85")
        self.assertEqual(lines[3], "Harapan Jaya,2024,,1.05")


if __name__ == "__main__":
    unittest.main()
