import json
import tempfile
import unittest
from pathlib import Path

from tools.export_readings import export

class ReadingReleaseTest(unittest.TestCase):
    def test_release_is_complete_and_contains_no_production_prompts(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "meanings.json"
            export(path)
            first = path.read_bytes()
            export(path)
            self.assertEqual(first, path.read_bytes())
            rows = json.loads(first)
            self.assertEqual(len(rows), 78)
            for row in rows.values():
                self.assertEqual(set(row), {"arcana", "upright_keywords", "reversed_keywords", "upright", "reversed"})
                for direction in ("upright", "reversed"):
                    self.assertTrue(row[direction]["themes"])
                    self.assertTrue(row[direction + "_keywords"])
