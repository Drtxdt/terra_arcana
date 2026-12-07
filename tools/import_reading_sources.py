"""Refresh only licensed reference fields from the two pinned datasets."""
import argparse
import json
from pathlib import Path
from urllib.request import urlopen

BOOK = Path(__file__).resolve().parents[1] / "catalog/meanings.json"

def download(repo, revision, path):
    url = f"https://raw.githubusercontent.com/{repo}/{revision}/{path}"
    with urlopen(url, timeout=30) as response:
        return response.read().decode("utf-8")

def refresh(book, modern, historical):
    tarovia = {card["slug"]: card for card in modern}
    star = {card["card_id"]: card for card in historical}
    articles = list(book["cards"].values())
    for key, lookup in (("tarovia", tarovia), ("starTarot", star)):
        ids = [card["sourceIds"][key] for card in articles]
        if len(ids) != 78 or len(lookup) != 78 or set(ids) != set(lookup):
            raise ValueError(f"Expected a bijective mapping for {key}")
    for card in articles:
        ids = card["sourceIds"]
        m = tarovia[ids["tarovia"]]
        h = star[ids["starTarot"]]
        if h["name"].lower().replace(" ", "-") != m["slug"]:
            raise ValueError(f"Reference identities differ for {ids}")
        card["modern"] = {key: m[key] for key in ("url", "core", "contexts")}
        for direction in ("upright", "reversed"):
            card[direction]["historical"] = h["divinatory_meanings"][direction]

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    book = json.loads(BOOK.read_text(encoding="utf8"))
    versions = book["sources"]
    modern = download("SecondWindLimited/tarovia-tarot-card-meanings", versions["tarovia"]["revision"], "data/tarot-cards.zh.json")
    historical = download("StarTarotOnline/tarot-rws-dataset", versions["starTarot"]["revision"], "data/cards.jsonl")
    refresh(book, json.loads(modern), [json.loads(line) for line in historical.splitlines()])
    if args.check:
        if book != json.loads(BOOK.read_text(encoding="utf8")):
            raise SystemExit("Bundled references differ from pinned releases")
    else:
        BOOK.write_text(json.dumps(book, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
