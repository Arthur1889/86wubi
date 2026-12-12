# 86 五笔拆字与字根离线练习器

本项目基于 [`wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi)（原 MIT License）进行了功能增强（修改日期：2026-12-11），并集成了来自 [`KyleBing/typepad`](https://github.com/KyleBing/typepad)（GPL-3.0）的高/中/低频 500 汉字训练字表及 [`rime/rime-wubi`](https://github.com/rime/rime-wubi)（LGPL-3.0）单字编码表，**整体依据 GPL-3.0 协议开源发布**。

## 新增与增强功能

1. **内置 15 篇分级练习文本**（全量收录单字 86 五笔编码，`localStorage` 按篇独立记忆进度）：
   - `[高频字词]` 《现代汉语高频前 500 字》《现代汉语高频中 500 字》《现代汉语高频后 500 字》《日常高频词组精选（连打词组）》
   - `[高频融合]` 《高频词汇融合实战 · 日常与思维篇》《高频词汇融合实战 · 职场与技术篇》《高频词汇融合实战 · 五笔词组提速篇》
   - `[专项训练]` 《一级简码与键名字专项》《86五笔难拆字与易错字特训》
   - `[综合文章]` 《冰灯（原版经典）》《浅谈广州早茶文化》
   - `[现代散文]` 朱自清《春》
   - `[经典古文]` 陶渊明《桃花源记》《陋室铭与爱莲说》
   - `[现代实用]` 《日常工作与工具效率随笔》
2. **两种打字引擎 + 专业跟打指标**：
   - 支持 **「系统输入法」** 与 **「内置 86 五笔直打」** 双模式（直打模式在英文状态下无需系统五笔输入法即可敲 `a–z` 出候选、空格上屏、数字选重、`z` 通配、四码唯一自动顶字上屏）。
   - 支持 **5 秒空闲自动暂停计时**、实时净速度（字/分）、击键（键/秒）、平均码长（键/字）、回改次数、整词连打统计，支持「跟随光标 / 固定顶栏」输入框切换、专注无干扰模式与可选底部键位指法引导。
3. **高频词汇融合与生疏字词闭环**：
   - 自动识别任意文章中的 700+ 高频词汇，支持正文高亮、浮窗四码词组连打提示、本篇高频词编码表跳练，以及「高频词融合文章生成器」（自然语境 / 穿插现有文章）。
   - 自动记录文章停顿/错误/看提示产生的生疏字词，并持久化字根错题本以错题权重提高复现概率；结算页支持完成打卡、顺次下一篇及一键针对生疏字词/高频词生成强化特训篇。
4. **字根与拆字查询 + 统计与多端云同步**：
   - 新增「字根与拆字查询」标签页（以及练习浮窗「拆解详情」直达）：支持按偏旁名称/符号（如 `氵`、`三点水`、`草字头`、`走之底`）、任意汉字/词组（展示离线拆字 GIF 图、简/全码、同码重码字、逐码字根解析与词组编码）、键位字母/区位（如 `I`、`43`）及编码反查（支持 `z` 通配），支持一键将难字加入强化清单，并附带可点击 25 键字根速查总图与常见例字。
   - 字根模式支持全键盘 25 键、五区专项、一级简码及持久化「错题复练」。
   - 内置练习统计与速度趋势柱状图、JSON 导出/导入备份，以及基于 `homeserver` SQLite sidecar（`86wubi-api`）的多端实时云同步。

## 本地运行

由于页面需要通过 `fetch('text.txt')` 加载资源并借助同源 `localStorage` 持久保存分篇进度与自定义文章，请使用本地 HTTP 服务打开：

```bash
python3 -m http.server 18767 --bind 127.0.0.1
```

然后在浏览器访问 `http://127.0.0.1:18767/`。也可直接运行原仓库自带的 `python3 run_server.py`。

## homeserver 部署与双向实时同步

- **Docker 部署配置**：[`deploy/docker-compose.yml`](deploy/docker-compose.yml) 与 [`deploy/nginx.conf`](deploy/nginx.conf)（使用 `nginx:alpine` 在 `homeserver` 的 `18767` 端口提供静态站点，HTML/JS/CSS 启用 `no-cache` 校验以实现热更新即时生效）。
- **homeserver 24×7 同步服务**：[`scripts/homeserver_sync.py`](scripts/homeserver_sync.py) 与 [`deploy/86wubi-sync.service`](deploy/86wubi-sync.service)（运行在 `homeserver` 的 `systemd --user` 常驻服务中，已开启 `linger`）：
  - 每 30 秒与 GitHub `origin/master` 自动保持同步（支持拉取远端更新、变基合并与自动推送）。
  - 实时监听 `homeserver:/home/arthur/dockers/86wubi/repo/` 的变动，自动热更新静态目录 `www/` 并提交推送到 GitHub。
- **Mac 本地改动同步**：Mac 本机不常驻后台进程；修改后执行 `git commit`（通过 `.git/hooks/post-commit` 自动触发）或运行 `python3 scripts/auto_sync.py --once`，即可将改动推送到 `homeserver` 仓库并自动热更新上线与同步至 GitHub。

## 重新生成离线数据（可选）

`wubi-data.js` 由 `scripts/build_data.py` 从本地 Rime 的 `wubi86.dict.yaml` 与 `cache/` 生成：

```bash
python3 scripts/build_data.py --dict /path/to/wubi86.dict.yaml
```

## 开源协议与致谢（Licenses & Attributions）

- **本衍生项目发布协议**：**GNU General Public License v3.0 (GPL-3.0)**（完整协议文本见 [`LICENSE`](LICENSE)）。
- **基础框架**：改编自 [`Chengke / wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi)（原 MIT 协议及版权声明完整保留于 [`LICENSES/MIT-86wubi.txt`](LICENSES/MIT-86wubi.txt)）；`cache/` 拆字图源自 `wb86.com` 与 `52wubi.com`（由上游收录）。
- **高频 / 中频 / 后 500 常用字表**：源自 [`KyleBing/typepad`](https://github.com/KyleBing/typepad)（`Article.js`，GPL-3.0）。
- **单字五笔 86 码表数据**（`wubi-data.js` 中的 `charCodes` 字段）：提取自 [`rime/rime-wubi`](https://github.com/rime/rime-wubi)（`wubi86.dict.yaml`，**LGPL-3.0**，完整协议见 [`LICENSES/LGPL-3.0.txt`](LICENSES/LGPL-3.0.txt)），并保留重建脚本 [`scripts/build_data.py`](scripts/build_data.py)。
- **Alpine.js**（`alpinejs-3.12.2.js`）：采用 **MIT License**。
- 详细变更与各组件许可说明见 [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md)。
