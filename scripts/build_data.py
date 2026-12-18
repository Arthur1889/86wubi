#!/usr/bin/env python3
"""Build sharded offline JSON datasets (`web/data/core.json` & `web/data/codes.json`) for 86wubi."""

from __future__ import annotations

import argparse
from collections import defaultdict
import json
from pathlib import Path
import os

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = REPO_ROOT / "content"
WEB_DIR = REPO_ROOT / "web"
GIF_DIR = WEB_DIR / "assets" / "gif"
OUT_DATA_DIR = WEB_DIR / "data"
CORE_PATH = OUT_DATA_DIR / "core.json"
CODES_PATH = OUT_DATA_DIR / "codes.json"

DEFAULT_DICT_CANDIDATES = [
    os.environ.get("WUBI_DICT_PATH", ""),
    os.path.expanduser("~/.local/share/fcitx5/rime/wubi86.dict.yaml"),
    os.path.expanduser("~/.local/share/fcitx/rime/wubi86.dict.yaml"),
    "/usr/share/rime-data/wubi86.dict.yaml",
]


def resolve_dict_path(explicit_path: str | None) -> str | None:
    """Return the first existing Rime wubi86 dictionary path."""
    candidates = [explicit_path] if explicit_path else []
    candidates.extend(DEFAULT_DICT_CANDIDATES)
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return None


def load_wubi_codes(dict_path: str | Path) -> dict[str, list[str]]:
    """Parse single-CJK-character 86 Wubi mappings from a Rime dict YAML file."""
    codes: dict[str, list[str]] = defaultdict(list)
    with open(dict_path, "r", encoding="utf-8") as f:
        in_data = False
        for line in f:
            line = line.rstrip("\n")
            if line == "...":
                in_data = True
                continue
            if not in_data or not line or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) < 2:
                continue
            word, code = parts[0], parts[1]
            if len(word) == 1 and "\u4e00" <= word <= "\u9fff":
                if code not in codes[word]:
                    codes[word].append(code)
    return dict(codes)


def load_existing_codes(codes_path: Path = CODES_PATH) -> dict[str, list[str]]:
    """Load existing `charCodes` from `web/data/codes.json` when no Rime dict is present."""
    if not codes_path.is_file():
        raise FileNotFoundError(
            f"Could not locate wubi86.dict.yaml or existing {codes_path}. "
            "Pass --dict /path/to/wubi86.dict.yaml or set WUBI_DICT_PATH."
        )
    data = json.loads(codes_path.read_text(encoding="utf-8"))
    char_codes = data.get("charCodes")
    if not isinstance(char_codes, dict) or not char_codes:
        raise ValueError(f"Invalid or empty charCodes in {codes_path}")
    return char_codes


def load_cached_chars(gif_dir: Path = GIF_DIR) -> list[str]:
    """Return sorted single-character stems that have a cached decomposition GIF."""
    if not gif_dir.is_dir():
        return []
    return sorted(
        p.stem for p in gif_dir.iterdir()
        if p.is_file() and p.suffix == ".gif" and len(p.stem) == 1
    )


def load_content_bundle(content_dir: Path = CONTENT_DIR) -> dict:
    """Load static keys, phrase groups, fusion sentences, and articles from `content/`."""
    keys = json.loads((content_dir / "wubi_keys.json").read_text(encoding="utf-8"))
    high_freq_groups = json.loads((content_dir / "high_freq_groups.json").read_text(encoding="utf-8"))
    fusion_sentences = json.loads((content_dir / "fusion_sentences.json").read_text(encoding="utf-8"))
    raw_articles = json.loads((content_dir / "articles.json").read_text(encoding="utf-8"))

    articles = []
    for item in raw_articles:
        text = item.get("text")
        if text is None and item.get("textFile"):
            text = (content_dir / item["textFile"]).read_text(encoding="utf-8").strip()
        if not isinstance(text, str) or not text.strip():
            raise ValueError(f"Article {item.get('id')!r} has empty text")
        articles.append({
            "id": item["id"],
            "title": item["title"],
            "category": item["category"],
            "text": text,
        })

    return {
        "articles": articles,
        "keys": keys,
        "highFreqGroups": high_freq_groups,
        "fusionSentences": fusion_sentences,
    }


def validate_dataset(bundle: dict, codes: dict[str, list[str]], cached_set: set[str]) -> list[str]:
    """Check character coverage across high-frequency words, sentences, and articles."""
    warnings: list[str] = []
    missing_hf = sorted({
        ch
        for grp in bundle["highFreqGroups"]
        for word in grp.get("words", [])
        for ch in word
        if ch not in codes
    })
    if missing_hf:
        warnings.append(f"Missing charCodes for highFreqGroups chars: {missing_hf}")

    missing_sent = sorted({
        ch
        for sent in bundle["fusionSentences"]
        for ch in sent
        if "\u4e00" <= ch <= "\u9fff" and ch not in codes
    })
    if missing_sent:
        warnings.append(f"Missing charCodes for fusionSentences chars: {missing_sent}")

    for art in bundle["articles"]:
        cjk = {ch for ch in art["text"] if "\u4e00" <= ch <= "\u9fff"}
        missing_code = sorted(ch for ch in cjk if ch not in codes)
        missing_cache = sorted(cjk - cached_set)
        if missing_code:
            warnings.append(f"Article [{art['id']}] missing charCodes: {missing_code}")
        print(
            f"Article [{art['id']}] {art['title']}: len={len(art['text'])}, "
            f"unique_cjk={len(cjk)}, missing_cache={len(missing_cache)}, missing_code={len(missing_code)}"
        )
    return warnings


def build_datasets(
    dict_path: str | None = None,
    strict: bool = False,
    content_dir: Path = CONTENT_DIR,
    gif_dir: Path = GIF_DIR,
    out_dir: Path = OUT_DATA_DIR,
) -> tuple[Path, Path]:
    """Generate `core.json` and `codes.json` into `out_dir`."""
    resolved = resolve_dict_path(dict_path)
    if resolved:
        codes = load_wubi_codes(resolved)
        source_label = resolved
    else:
        codes = load_existing_codes(out_dir / "codes.json")
        source_label = f"existing {out_dir / 'codes.json'}"

    bundle = load_content_bundle(content_dir)
    cached_chars = load_cached_chars(gif_dir)
    print(f"Loaded {len(codes)} single-char Wubi entries from {source_label}, {len(cached_chars)} cached GIFs.")

    warnings = validate_dataset(bundle, codes, set(cached_chars))
    for w in warnings:
        print(f"WARNING: {w}")
    if strict and warnings:
        raise ValueError("Dataset validation failed under --strict:\n" + "\n".join(warnings))

    out_dir.mkdir(parents=True, exist_ok=True)
    core_payload = {
        **bundle,
        "cachedChars": "".join(cached_chars),
    }
    codes_payload = {
        "charCodes": codes,
    }

    core_path = out_dir / "core.json"
    codes_path = out_dir / "codes.json"
    core_path.write_text(json.dumps(core_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    codes_path.write_text(json.dumps(codes_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {core_path} ({core_path.stat().st_size} bytes) and {codes_path} ({codes_path.stat().st_size} bytes)")
    return core_path, codes_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Build sharded offline JSON datasets for 86wubi.")
    parser.add_argument("--dict", help="Path to Rime wubi86.dict.yaml")
    parser.add_argument("--strict", action="store_true", help="Fail if any article or phrase character lacks charCodes.")
    args = parser.parse_args()
    build_datasets(dict_path=args.dict, strict=args.strict)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
