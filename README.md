# 86 五笔拆字与字根离线练习器

本项目基于 [`wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi)（原 MIT License）进行了深度功能增强，并集成了来自 [`KyleBing/typepad`](https://github.com/KyleBing/typepad)（GPL-3.0）的高/中/低频 500 汉字训练字表及 [`rime/rime-wubi`](https://github.com/rime/rime-wubi)（LGPL-3.0）单字编码表，**整体依据 GPL-3.0 协议开源发布**。

## 目录结构

```text
.
├── index.html                 # 主页面（四标签：文章拆字、字根简码、字根查询、口诀简码表）
├── style.css                  # 浅色/夜间主题样式、光标候选锚定与简码矩阵样式
├── script.js                  # 练习引擎、直打码表、高频词分词、水平评估与云同步逻辑
├── wubi-data.js               # 离线编译数据集（25 篇文章、20,913 单字编码、4,466 GIF 索引）
├── alpinejs-3.12.2.js         # 前端响应式框架（离线内置）
├── cache/                     # 4,466 张汉字五笔拆字动态 GIF 图
├── data/                      # 原始文本语料与参考字表（text.txt / text02.txt / dict1.txt / dict2.txt）
├── scripts/
│   ├── build_data.py          # 从 Rime 词典与 data/ 生成 wubi-data.js
│   ├── run_server.py          # 带本地缓存回退的轻量 HTTP 测试服务（默认端口 8000）
│   ├── auto_sync.py           # Mac 按需/提交后同步推送至 homeserver 与 GitHub
│   └── homeserver_sync.py     # homeserver 24×7 同步守护进程（热更新 www/ 与双向同步 GitHub）
├── deploy/                    # homeserver Docker Compose、nginx 反代、SQLite 同步 API、systemd 配置
├── LICENSES/                  # 第三方协议原文（MIT / LGPL-3.0）
├── LICENSE                    # 本项目 GPL-3.0 协议全文
└── THIRD_PARTY_LICENSES.md    # 第三方组件与数据集许可说明
```

## 核心功能

1. **内置 25 篇分级练习文本**（全量收录单字 86 五笔编码，`localStorage` 按篇独立保存进度）：
   - `[高频字词]` 《现代汉语高频前/中/后 500 字》《日常高频词组精选》
   - `[高频融合]` 10 篇高密度高频词汇实战短文（覆盖率 58%–72%，涵盖日常思维、职场技术、词组提速、生活自律、团队沟通、刻意练习、运维同步、决策逻辑、城市生活、二百高频词速成）
   - `[专项训练]` 《一二级简码高密度顺滑连打短文》《一级简码与键名字专项》《86五笔难拆字与易错字特训》
   - `[综合文章]` 《冰灯（原版经典）》《浅谈广州早茶文化》
   - `[现代散文]` 朱自清《春》《背影·节选》
   - `[经典古文]` 《桃花源记》《陋室铭与爱莲说》
   - `[现代实用]` 《五笔提速进阶：减少回改与提高整词比》《日常工作与工具效率随笔》
2. **双模输入引擎 + 专业跟打定位与指标**：
   - 支持 **「系统输入法」** 与 **「内置 86 五笔直打」** 双模式（直打无需切系统输入法即可 `a–z` 出候选、`z` 通配、四码唯一自动上屏）。
   - 三种输入框定位方式：默认 **`顶部拆字 + 光标候选（推荐）`** 将拆字图与词组稳固显示于顶部提示栏、同时把系统输入法候选框/内置候选条紧贴待打字符正下方，兼顾零遮挡与眼动连贯；另有 `全固定顶部` 与 `完整跟随光标浮窗`。
   - 支持 **5 秒空闲自动暂停计时**、实时净速度（字/分）、**实时准确率（%）**、击键（键/秒）、平均码长（键/字）、回改次数、错字闪红反馈、专注模式与可选底部键位指法引导。
3. **高频词融合与自衰减生疏词闭环**：
   - 内置 6 大分类共 **1,026 个高频词汇**与 77 句融合语料，支持文章内整词高亮、四码连打提示与「高频词融合文章生成器」。
   - 自动记录停顿/错误/提示字词形成生疏字词本；支持点击查阅拆解、手动标为已掌握移除，并在后续流畅敲对/专项特训时自动衰减消重。
4. **打完自动打卡 + 五档打字水平综合总结**：
   - 文章打完即自动完成打卡、记录成绩与曲线，并同步云端。
   - 根据近期均速、准确率、整词覆盖率、平均码长、字根题库正确率与错题区位，自动评定 `Lv.1 字根初识` 至 `Lv.5 极速大师` 五档段位并生成针对性改进建议。
5. **字根查询与「口诀与简码表」全览**：
   - 「字根与拆字查询」支持偏旁名称/符号、单字、词组、区位及编码反查；
   - 「口诀与简码表」集中收录五区 25 键字根总口诀、单字/词组编码口诀、5×3 末笔字型交叉识别码矩阵，以及 25 一级简码、616 二级简码（含 25×25 经典总表矩阵）与 5,173 三级简码全表，并支持一键生成简码特训篇。
6. **homeserver 多端云同步（含防覆盖合并）**：
   - 基于 `deploy/sync_api.py`（SQLite sidecar）提供多端进度、生疏词、练习曲线、错题本与偏好设置同步；服务端校验证书时间戳防陈旧覆盖，标签页切回前台时自动增量拉取。

## 本地运行

所有正文与 20,913 条单字编码已离线打包在 `wubi-data.js`，通过本地静态 HTTP 服务启动即可使用（保证同源 `localStorage` 正常持久化）：

```bash
python3 -m http.server 18767 --bind 127.0.0.1
```

然后访问 `http://127.0.0.1:18767/`。也可运行 `python3 scripts/run_server.py -b 127.0.0.1 18767`。

## homeserver 部署与双向实时同步

- **Docker 部署配置**：[`deploy/docker-compose.yml`](deploy/docker-compose.yml) 与 [`deploy/nginx.conf`](deploy/nginx.conf)（`nginx:alpine` 托管静态站点于 `18767` 端口，`sync_api.py` 托管 `/api/state` SQLite 同步服务）。
- **homeserver 24×7 同步服务**：[`scripts/homeserver_sync.py`](scripts/homeserver_sync.py) 与 [`deploy/86wubi-sync.service`](deploy/86wubi-sync.service)（`systemd --user` 常驻，自动同步 `www/`、变更时自动重建容器，并定时与 GitHub 同步）。
- **Mac 按需同步**：`.git/hooks/post-commit` 或运行 `python3 scripts/auto_sync.py --once` 推送变更到 `homeserver`（并尝试推送至 GitHub `origin`）。

## 重新生成离线数据（可选）

```bash
python3 scripts/build_data.py --dict /path/to/wubi86.dict.yaml
```

若不传 `--dict`，脚本会自动从现有 `wubi-data.js` 继承 `charCodes` 仅重建文章、高频词库与 `cache/` 索引。

## 开源协议与致谢（Licenses & Attributions）

- **本衍生项目发布协议**：**GNU General Public License v3.0 (GPL-3.0)**（完整协议文本见 [`LICENSE`](LICENSE)）。
- **基础框架**：改编自 [`Chengke / wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi)（原 MIT 协议及版权声明完整保留于 [`LICENSES/MIT-86wubi.txt`](LICENSES/MIT-86wubi.txt)）；`cache/` 拆字图源自 `wb86.com` 与 `52wubi.com`（由上游收录）。
- **高频 / 中频 / 后 500 常用字表**：源自 [`KyleBing/typepad`](https://github.com/KyleBing/typepad)（`Article.js`，GPL-3.0）。
- **单字五笔 86 码表数据**（`wubi-data.js` 中的 `charCodes` 字段）：提取自 [`rime/rime-wubi`](https://github.com/rime/rime-wubi)（`wubi86.dict.yaml`，**LGPL-3.0**，完整协议见 [`LICENSES/LGPL-3.0.txt`](LICENSES/LGPL-3.0.txt)），并保留重建脚本 [`scripts/build_data.py`](scripts/build_data.py)。
- **Alpine.js**（`alpinejs-3.12.2.js`）：采用 **MIT License**。
- 详细变更与各组件许可说明见 [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md)。
