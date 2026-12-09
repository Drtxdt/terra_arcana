import json
import tempfile
import unittest
from pathlib import Path

from tools.export_readings import PUBLIC, RELEASE, ROOT, export, sync_labels

class ReadingReleaseTest(unittest.TestCase):
    def test_release_is_complete_and_contains_no_production_prompts(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "meanings.json"
            export(path)
            first = path.read_bytes()
            export(path)
            self.assertEqual(first, path.read_bytes())
            book = json.loads(first)
            rows = book["cards"]
            self.assertEqual(len(rows), 78)
            for row in rows.values():
                self.assertNotIn("composition",row)
                self.assertIn("tarovia",row["sourceIds"])
                for direction in ("upright", "reversed"):
                    self.assertTrue(row[direction]["themes"])
                    self.assertTrue(row[direction + "_keywords"])

    def test_checked_in_outputs_match_the_editorial_master(self):
        book = json.loads((ROOT / "catalog/meanings.json").read_text(encoding="utf8"))
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "meanings.json"
            export(path)
            for name in ("meanings.json", "copy.js"):
                self.assertEqual((path.parent / name).read_text(encoding="utf8"),
                                 (RELEASE.parent / name).read_text(encoding="utf8"))
        for path in ("index.html", "sandbox/index.html", "six-card.html"):
            html = (PUBLIC / path).read_text(encoding="utf8")
            self.assertEqual(html, sync_labels(html, book["copy"]["ui"]))
        deck = json.loads((ROOT / "catalog/cards.json").read_text(encoding="utf8"))
        for source in ("tarovia", "starTarot"):
            self.assertEqual(len({r["sourceIds"][source] for r in book["cards"].values()}),78)
        for card in deck:
            record = book["cards"][card["id"]]
            self.assertEqual(record["sourceIds"]["tarovia"], card["title_en"].lower().replace(" ", "-"))
            self.assertIn(record["sourceIds"]["tarovia"], record["modern"]["url"])
            self.assertTrue(record["terra"] and record["modern"]["contexts"])
            self.assertNotEqual(record["upright"]["essay"], record["reversed"]["essay"])
