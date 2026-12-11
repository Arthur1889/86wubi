# 86 五笔拆字与字根离线练习器

本项目是基于开源项目 [`wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi)（MIT License）的本地增强版，在保留原版「文章跟字输入 + 实时显示 86 五笔拆字图」核心交互的基础上，扩充了多篇分级文章、25 键字根与一级简码交互练习、单字五笔编码提示及自定义文章管理功能，支持 100% 离线静态服务运行。

## 新增与增强功能

1. **内置 10 篇分级练习文本**（全量收录单字 86 五笔编码，`localStorage` 按篇独立记忆进度）：
   - `[综合文章]` 《冰灯（原版经典）》《浅谈广州早茶文化》
   - `[专项训练]` 《一级简码与键名字专项》《86五笔难拆字与易错字特训》
   - `[单字强化]` 《常见规范字表 · 一级前 500 字》《常见规范字表 · 一级中 500 字》（源自原仓库 `dict1.txt`）
   - `[现代散文]` 朱自清《春》
   - `[经典古文]` 陶渊明《桃花源记》《陋室铭与爱莲说》
   - `[现代实用]` 《日常工作与工具效率随笔》
2. **86 五笔字根与一级简码练习模式**：
   - 支持全键盘 25 键、按五区（一区横 `GFDSA` / 二区竖 `HJKLM` / 三区撇 `TREWQ` / 四区捺 `YUIOP` / 五区折 `NBVCX`）、一级简码专项及「错题复练」。
   - 内置 25 键交互式五笔字根与助记口诀总图，支持直接敲击键盘或点击键位作答，并检测中文输入法拦截提示切换英文状态。
3. **编码提示与自定义文章管理**：
   - `Tab` 一键开关当前字简码/全码与首键区位提示；遇少数 `cache/` 未收录生僻字时优雅回退文字与编码显示，不显示裂图。
   - 支持新建、编辑、保存与删除多篇自定义文章，支持自动跳过标点、进度条与实时打字速度（字/分）、夜间深色模式及小/中/大字号调节。

## 本地运行

由于页面需要通过 `fetch('text.txt')` 加载资源并借助同源 `localStorage` 持久保存分篇进度与自定义文章，请使用本地 HTTP 服务打开：

```bash
python3 -m http.server 18767 --bind 127.0.0.1
```

然后在浏览器访问 `http://127.0.0.1:18767/`。也可直接运行原仓库自带的 `python3 run_server.py`。

## 重新生成离线数据（可选）

`wubi-data.js` 由 `scripts/build_data.py` 从本地 Rime 的 `wubi86.dict.yaml` 与 `cache/` 生成：

```bash
python3 scripts/build_data.py --dict /path/to/wubi86.dict.yaml
```

## 开源协议与致谢（Licenses & Attributions）

- **主程序与原有资源**：沿用原作者 [`Chengke / wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi) 的 **MIT License**（完整协议与版权声明保留于 [`LICENSE.txt`](LICENSE.txt)）。`cache/` 目录中的汉字拆字图源自 `wb86.com` 与 `52wubi.com`（由上游仓库收录整理）。
- **单字五笔 86 码表数据**（`wubi-data.js` 中的 `charCodes` 字段）：提取自 [`rime/rime-wubi`](https://github.com/rime/rime-wubi) 项目的 `wubi86.dict.yaml`，依据 **GNU Lesser General Public License v3.0 (LGPL-3.0)** 授权使用（完整协议原文见 [`LICENSES/LGPL-3.0.txt`](LICENSES/LGPL-3.0.txt)），并保留重建脚本 [`scripts/build_data.py`](scripts/build_data.py)。
- **Alpine.js**（`alpinejs-3.12.2.js`）：采用 **MIT License**。
- 详细第三方许可说明见 [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md)。
