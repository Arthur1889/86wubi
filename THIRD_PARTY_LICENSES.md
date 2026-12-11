# Third-Party Licenses & Attributions

This project is an enhanced derivative of [`wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi) and adheres to the licenses of all upstream software and data components included in this repository:

## 1. Base Application (`wongsingfo/86wubi`)
- **Upstream Repository**: https://github.com/wongsingfo/86wubi
- **License**: MIT License (see [`LICENSE.txt`](LICENSE.txt))
- **Copyright**: Copyright (c) 2021 Chengke
- **Scope**: Original HTML/CSS/JS application, `dict1.txt`, `dict2.txt`, `text.txt`, `text02.txt`, `run_server.py`, and pre-cached decomposition GIFs under `cache/` (originally collected from `wb86.com` and `52wubi.com` per upstream README).

## 2. Single-Character Wubi 86 Code Table (`wubi-data.js` -> `charCodes`)
- **Upstream Repository**: https://github.com/rime/rime-wubi (`wubi86.dict.yaml`)
- **License**: GNU Lesser General Public License v3.0 (LGPL-3.0) (see [`LICENSES/LGPL-3.0.txt`](LICENSES/LGPL-3.0.txt))
- **Compliance Notice**: The single-character code lookup table `charCodes` inside `wubi-data.js` is extracted from `wubi86.dict.yaml` of `rime/rime-wubi`. Users may inspect, modify, or regenerate `wubi-data.js` from any compatible `wubi86.dict.yaml` using [`scripts/build_data.py`](scripts/build_data.py).

## 3. Alpine.js (`alpinejs-3.12.2.js`)
- **Upstream Repository**: https://github.com/alpinejs/alpine
- **License**: MIT License
- **Copyright**: Copyright (c) 2019-2023 Caleb Porzio and contributors
