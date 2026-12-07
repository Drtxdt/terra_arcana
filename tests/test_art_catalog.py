import hashlib
import json
import subprocess
import sys
import unittest
from html.parser import HTMLParser
from pathlib import Path

from tools.enrich_cards import enrich


ROOT = Path(__file__).resolve().parents[1]
FINAL = ROOT / 'output/final/gpt-image-2.6-sunburst'


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


class Gallery(HTMLParser):
    def __init__(self):
        super().__init__()
        self.files = []
        self.anchors = set()
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.add(attrs['id'])
        for attribute in ('href', 'src'):
            target = attrs.get(attribute)
            if target and target.startswith('#'):
                self.anchors.add(target[1:])
            elif target:
                self.files.append(target)


class CatalogTests(unittest.TestCase):
    def test_committed_catalog_matches_one_step_rebuild(self):
        subprocess.run([sys.executable, ROOT / 'tools/build_catalog.py', '--check'], check=True)

    def test_enrichment_is_stable_by_id(self):
        cards = read_json(ROOT / 'catalog/cards.json')
        expected = {card['id']: dict(card) for card in cards}
        cards.reverse()
        for card in cards:
            del card['upright_keywords'], card['reversed_keywords']
        enrich(cards)
        self.assertEqual(expected, {card['id']: card for card in cards})

    def test_missing_or_duplicate_id_fails(self):
        cards = read_json(ROOT / 'catalog/cards.json')
        with self.assertRaises(ValueError):
            enrich(cards[:-1])
        cards[1] = cards[0]
        with self.assertRaises(ValueError):
            enrich(cards)

    def test_release_art_matches_manifest(self):
        cards = read_json(ROOT / 'catalog/cards.json')
        entries = read_json(FINAL / 'deck-final.json')
        ids = {c['id'] for c in cards}
        self.assertEqual(len(ids), 78)
        self.assertEqual({e['id'] for e in entries}, ids)
        self.assertEqual(len(entries), 78)
        self.assertEqual({c['production_status'] for c in cards}, {'final'})
        back = read_json(ROOT / 'output/card-backs/final/symmetry-check.json')
        self.assertEqual({e['back_file'] for e in entries}, {back['file']})
        self.assertEqual(hashlib.sha256((ROOT / back['file']).read_bytes()).hexdigest(), back['sha256'])
        self.assertEqual(back['different_pixels'], 0)
        for entry in entries:
            with self.subTest(card=entry['id']):
                file = ROOT / entry['file']
                self.assertEqual(file, FINAL / (entry['id'] + '.png'))
                self.assertEqual(hashlib.sha256(file.read_bytes()).hexdigest(), entry['sha256'])
                self.assertTrue((FINAL / 'gallery/thumb' / (entry['id'] + '.jpg')).is_file())

    def test_public_gallery_links_resolve_inside_the_release(self):
        parser = Gallery()
        gallery = FINAL / 'gallery'
        parser.feed((gallery / 'index.html').read_text(encoding='utf-8'))
        self.assertLessEqual(parser.anchors, parser.ids)
        for target in parser.files:
            file = (gallery / target).resolve()
            self.assertTrue(file.is_relative_to(FINAL), target)
            self.assertTrue(file.is_file(), target)
        entries = read_json(FINAL / 'deck-final.json')
        self.assertEqual({f"../{e['id']}.png" for e in entries}, {f for f in parser.files if f.endswith('.png')})
