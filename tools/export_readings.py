"""Build the browser's interpretation index from reviewed local sources."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def export(target):
    cards = json.loads((ROOT / "catalog/cards.json").read_text(encoding="utf-8"))
    rows = {c["id"]: {key: c[key] for key in ("arcana", "upright_keywords", "reversed_keywords")} for c in cards}
    if len(cards) != 78 or len(rows) != 78:
        raise ValueError("Expected 78 unique cards")
    stories = json.loads((ROOT / "catalog/meanings.json").read_text(encoding="utf-8"))
    if rows.keys() != stories.keys():
        raise ValueError("Card and meaning IDs differ")
    for card_id, row in rows.items():
        for direction in ("upright", "reversed"):
            side = stories[card_id][direction]
            if not all(side.get(key) for key in ("core", "challenge", "advice", "themes")):
                raise ValueError(f"Incomplete meaning: {card_id}/{direction}")
            row[direction] = side
    target.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("target", type=Path)
    export(parser.parse_args().target)
