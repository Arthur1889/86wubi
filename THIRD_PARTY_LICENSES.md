# Third-Party Licenses & Modification Notice

This repository is a modified derivative work distributed under the **GNU General Public License v3.0 (GPL-3.0)** (see [`LICENSE`](LICENSE)), modified on **2026-12-11** (refactored on **2026-12-18**) by Arthur1889 based on the upstream projects and data listed below.

## 1. Base Application (`wongsingfo/86wubi`)
- **Upstream Repository**: https://github.com/wongsingfo/86wubi
- **Original License**: MIT License (preserved verbatim at [`LICENSES/MIT-86wubi.txt`](LICENSES/MIT-86wubi.txt))
- **Copyright**: Copyright (c) 2021 Chengke
- **Scope**: Base HTML/CSS/JS application skeleton, `content/raw/text.txt`, `content/raw/text02.txt`, and pre-cached decomposition GIFs under `web/assets/gif/` (sourced from `wb86.com` and `52wubi.com` per upstream README).
- **Relicensing Note**: Under the MIT License terms, this modified combined work is conveyed under GPL-3.0 while retaining the original MIT copyright and permission notice.

## 2. High/Mid/Tail 500 Frequency Character Sets (`content/articles.json` -> `top500`, `mid500`, `tail500`)
- **Upstream Repository**: https://github.com/KyleBing/typepad (`js/class/Article.js`)
- **License**: GNU General Public License v3.0 (GPL-3.0) (see [`LICENSE`](LICENSE))
- **Scope**: The `现代汉语高频前 500 字` (`top500`), `现代汉语高频中 500 字` (`mid500`), and `现代汉语高频后 500 字` (`tail500`) character practice lists.

## 3. Single-Character Wubi 86 Code Table (`web/data/codes.json` -> `charCodes`)
- **Upstream Repository**: https://github.com/rime/rime-wubi (`wubi86.dict.yaml`)
- **License**: GNU Lesser General Public License v3.0 (LGPL-3.0) (see [`LICENSES/LGPL-3.0.txt`](LICENSES/LGPL-3.0.txt))
- **Notice**: Compatible with GPL-3.0 (LGPL-3.0 Section 3). Users may inspect, modify, or regenerate `web/data/` from any compatible `wubi86.dict.yaml` using [`scripts/build_data.py`](scripts/build_data.py).

## 4. Alpine.js (`web/vendor/alpinejs-3.12.2.js`)
- **Upstream Repository**: https://github.com/alpinejs/alpine
- **License**: MIT License
- **Copyright**: Copyright (c) 2019-2023 Caleb Porzio and contributors
