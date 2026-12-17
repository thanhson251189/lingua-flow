"""Sinh asset tần suất từ tiếng Anh offline cho LinguaFlow.

Nguồn: wordfreq 3.1.1 (Robyn Speer) — dữ liệu CC BY-SA 4.0.
Cần cài khi build: pip install wordfreq

Chạy: python scripts/build-word-frequency.py
Đầu ra: public/catalog/appewa/frequency/en-top50k.json.gz
"""

from __future__ import annotations

import gzip
import importlib.metadata
import json
import re
from pathlib import Path

from wordfreq import top_n_list, zipf_frequency

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "public" / "catalog" / "appewa" / "frequency" / "en-top50k.json.gz"
LIMIT = 50_000
WORD_RE = re.compile(r"[a-z][a-z'-]*")


def main() -> None:
    version = importlib.metadata.version("wordfreq")
    collected: list[list[object]] = []
    # Lấy dư rồi lọc ký tự số/dấu để vẫn đủ 50.000 từ chỉ gồm chữ Latin.
    for word in top_n_list("en", LIMIT + 2000):
        if len(collected) >= LIMIT:
            break
        if not WORD_RE.fullmatch(word):
            continue
        collected.append([word, round(zipf_frequency(word, "en"), 2)])

    payload = {
        "version": 1,
        "source": f"wordfreq {version} — top_n_list('en') + zipf_frequency",
        "license": "CC BY-SA 4.0",
        "attribution": "wordfreq by Robyn Speer (Luminoso)",
        "generatedAt": "2026-12-17",
        "words": collected,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with OUTPUT.open("wb") as file:
        with gzip.GzipFile(filename="", mode="wb", fileobj=file, mtime=0) as gz:
            gz.write(raw)
    print(f"Wrote {OUTPUT.relative_to(ROOT)}: {len(collected)} words, {OUTPUT.stat().st_size} bytes gz")


if __name__ == "__main__":
    main()
