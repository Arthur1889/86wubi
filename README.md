# 86 五笔拆字与字根离线练习器

本项目基于 [`wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi)（原 MIT License）进行了深度功能增强，并集成了来自 [`KyleBing/typepad`](https://github.com/KyleBing/typepad)（GPL-3.0）的高/中/低频 500 汉字训练字表及 [`rime/rime-wubi`](https://github.com/rime/rime-wubi)（LGPL-3.0）单字编码表，**整体依据 GPL-3.0 协议开源发布**。

## 目录结构

```text
.
├── web/                       # 纯静态 Web 根目录（零 Node 构建依赖，原生 ES Modules）
│   ├── index.html             # 主页面壳层（文章拆字、字根简码、字根查询、口诀简码表）
│   ├── vendor/                # 离线前端运行库（alpinejs-3.12.2.js）
│   ├── styles/                # 按职责拆层样式（tokens / layout / article / modes）
│   ├── src/                   # 原生 ES Modules 前端源码
│   │   ├── main.js            # 入口组合与确定性启动调度
│   │   ├── constants.js       # 键位、标点映射、段位规则、存储键常量
│   │   ├── utils/             # Fisher-Yates 洗牌与纯文本判定工具
│   │   ├── store/             # localStorage 安全存储与多端云同步合并
│   │   ├── engine/            # 五笔四码编解码、分词、融合组篇与直打纯引擎
│   │   ├── features/          # 文章、统计、字根、查字与简码表（懒构建）视图模块
│   │   └── data/              # 分片数据集异步加载器
│   ├── data/                  # 由 scripts/build_data.py 编译的离线 JSON（core.json / codes.json）
│   └── assets/gif/            # 4,466 张汉字五笔拆字动态 GIF 图
├── content/                   # 与脚本解耦的内置语料与字根元数据
│   ├── articles.json          # 25 篇内置文章元数据与正文索引
│   ├── high_freq_groups.json  # 6 大分类共 1,026 个高频词汇
│   ├── fusion_sentences.json  # 77 句高频融合训练语料
│   ├── wubi_keys.json         # 五区 25 键字根口诀与部首清单
│   └── raw/                   # 原始文章正文（text.txt / text02.txt）
├── server/
│   └── sync_api.py            # SQLite 多端进度云同步 HTTP API 服务
├── deploy/                    # 容器与运维编排
│   ├── docker-compose.yml     # Nginx + sync_api 双容器编排（18767 端口）
│   ├── nginx.conf             # 静态资源缓存、GIF 长缓存与 /api/* 反代配置
│   └── systemd/               # homeserver 守护进程服务单元
├── scripts/                   # 数据构建、本地开发与跨端同步脚本
│   ├── build_data.py          # 从 content/ + Rime 词典编译 web/data/*.json（支持 --strict）
│   ├── dev_server.py          # 本地开发服务器（支持 --with-api 一键联调云同步）
│   ├── homeserver_sync.py     # homeserver 24×7 监听同步与容器热更新守护
│   └── auto_sync.py           # 本地按需同步至 homeserver 与 GitHub
├── tests/                     # 自动化单元测试套件（node:test + Python unittest）
├── LICENSES/                  # 第三方协议原文（MIT / LGPL-3.0）
├── LICENSE                    # 本项目 GPL-3.0 协议全文
└── THIRD_PARTY_LICENSES.md    # 第三方组件与数据集许可说明
```

## 核心功能

1. **内置 25 篇分级练习文本**（全量收录单字 86 五笔编码，`localStorage` 按篇独立保存进度）：
   - `[高频字词]` 《现代汉语高频前/中/后 500 字》《日常高频词组精选》
   - `[高频融合]` 10 篇高密度高频词汇实战短文
   - `[专项训练]` 《一二级简码高密度顺滑连打短文》《一级简码与键名字专项》《86五笔难拆字与易错字特训》
   - `[综合文章]` 《冰灯（原版经典）》《浅谈广州早茶文化》
   - `[现代散文]` 朱自清《春》《背影·节选》
   - `[经典古文]` 《桃花源记》《陋室铭与爱莲说》
   - `[现代实用]` 《五笔提速进阶：减少回改与提高整词比》《日常工作与工具效率随笔》
2. **双模输入引擎 + 专业跟打定位与指标**：
   - 支持 **「系统输入法」** 与 **「内置 86 五笔直打」** 双模式（`z` 通配、四码唯一自动上屏）；
   - 三种输入框定位方式：`顶部拆字 + 光标候选（推荐）`、`全固定顶部` 与 `完整跟随光标浮窗`；
   - 支持 5 秒空闲自动暂停计时、实时净速度（字/分）、实时准确率（%）、击键（键/秒）、平均码长（键/字）、回改次数与生疏字词自衰减特训闭环。
3. **打完自动打卡 + 五档打字水平综合总结**（`Lv.1 字根初识` 至 `Lv.5 极速大师`）。
4. **字根查询与「口诀与简码表」全览**（异步加载编码与按需懒构建一二三级简码矩阵，首屏零阻塞）。
5. **homeserver 多端云同步**（`server/sync_api.py` + 防陈旧覆盖校验与删除标记同步）。

## 本地运行与测试

```bash
# 仅启动静态站点（http://127.0.0.1:18767/）
python3 scripts/dev_server.py

# 带本地临时 SQLite /api/state 联调启动
python3 scripts/dev_server.py --with-api

# 重新编译分片离线数据（可加 --strict 校验全语料零缺码）
python3 scripts/build_data.py --strict

# 运行前后端与数据构建自动化测试
node --test tests/test_engine.mjs
python3 -m unittest discover -s tests -v
```

## 开源协议与致谢（Licenses & Attributions）

- **本衍生项目发布协议**：**GNU General Public License v3.0 (GPL-3.0)**（完整协议文本见 [`LICENSE`](LICENSE)）。
- **基础框架**：改编自 [`Chengke / wongsingfo/86wubi`](https://github.com/wongsingfo/86wubi)（原 MIT 协议及版权声明完整保留于 [`LICENSES/MIT-86wubi.txt`](LICENSES/MIT-86wubi.txt)）；`web/assets/gif/` 拆字图源自 `wb86.com` 与 `52wubi.com`（由上游收录）。
- **高频 / 中频 / 后 500 常用字表**：源自 [`KyleBing/typepad`](https://github.com/KyleBing/typepad)（`Article.js`，GPL-3.0）。
- **单字五笔 86 码表数据**（`web/data/codes.json`）：提取自 [`rime/rime-wubi`](https://github.com/rime/rime-wubi)（`wubi86.dict.yaml`，**LGPL-3.0**，完整协议见 [`LICENSES/LGPL-3.0.txt`](LICENSES/LGPL-3.0.txt)），并保留重建脚本 [`scripts/build_data.py`](scripts/build_data.py)。
- **Alpine.js**（`web/vendor/alpinejs-3.12.2.js`）：采用 **MIT License**。
- 详细变更与各组件许可说明见 [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md)。
