#!/usr/bin/python3
"""Generate offline wubi-data.js from a local Rime wubi86.dict.yaml, GIF cache, articles, and 25-key radicals."""

import argparse
import json
import os
from collections import defaultdict

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE_DIR = os.path.join(APP_DIR, "cache")
OUT_PATH = os.path.join(APP_DIR, "wubi-data.js")
DEFAULT_DICT_CANDIDATES = [
    os.environ.get("WUBI_DICT_PATH", ""),
    os.path.expanduser("~/.local/share/fcitx5/rime/wubi86.dict.yaml"),
    os.path.expanduser("~/.local/share/fcitx/rime/wubi86.dict.yaml"),
    "/usr/share/rime-data/wubi86.dict.yaml",
]


def resolve_dict_path(explicit_path: str | None) -> str:
    candidates = [explicit_path] if explicit_path else []
    candidates.extend(DEFAULT_DICT_CANDIDATES)
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    raise FileNotFoundError(
        "Could not locate wubi86.dict.yaml. Pass --dict /path/to/wubi86.dict.yaml or set WUBI_DICT_PATH."
    )


def read_text(rel_path: str) -> str:
    with open(os.path.join(APP_DIR, rel_path), "r", encoding="utf-8") as f:
        return f.read().strip()


def load_wubi_codes(dict_path: str) -> dict[str, list[str]]:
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


def load_cached_chars(cache_dir: str) -> list[str]:
    chars = sorted(f[:-4] for f in os.listdir(cache_dir) if f.endswith(".gif") and len(f[:-4]) == 1)
    return chars


WUBI_KEYS = [
    # 1区 横 GFDSA
    {
        "key": "g", "zone": 1, "pos": "11", "zoneName": "一区·横", "keyName": "王", "level1": "一",
        "mnemonic": "王旁青头戋（兼）五一",
        "radicals": [
            {"glyph": "王", "label": "王（键名）"},
            {"glyph": "一", "label": "一（横）"},
            {"glyph": "五", "label": "五"},
            {"glyph": "戋", "label": "戋"},
            {"glyph": "龶", "label": "青字头"},
            {"glyph": "𤣩", "label": "斜玉旁"},
        ],
    },
    {
        "key": "f", "zone": 1, "pos": "12", "zoneName": "一区·横", "keyName": "土", "level1": "地",
        "mnemonic": "土士二干十寸雨",
        "radicals": [
            {"glyph": "土", "label": "土（键名）"},
            {"glyph": "士", "label": "士"},
            {"glyph": "二", "label": "二"},
            {"glyph": "干", "label": "干"},
            {"glyph": "十", "label": "十"},
            {"glyph": "寸", "label": "寸"},
            {"glyph": "雨", "label": "雨"},
            {"glyph": "⻗", "label": "雨字头"},
        ],
    },
    {
        "key": "d", "zone": 1, "pos": "13", "zoneName": "一区·横", "keyName": "大", "level1": "在",
        "mnemonic": "大犬三（羊）古石厂",
        "radicals": [
            {"glyph": "大", "label": "大（键名）"},
            {"glyph": "犬", "label": "犬"},
            {"glyph": "三", "label": "三"},
            {"glyph": "古", "label": "古"},
            {"glyph": "石", "label": "石"},
            {"glyph": "厂", "label": "厂"},
            {"glyph": "𠂇", "label": "左/在偏旁"},
            {"glyph": "𦍌", "label": "羊头去点"},
        ],
    },
    {
        "key": "s", "zone": 1, "pos": "14", "zoneName": "一区·横", "keyName": "木", "level1": "要",
        "mnemonic": "木丁西",
        "radicals": [
            {"glyph": "木", "label": "木（键名）"},
            {"glyph": "丁", "label": "丁"},
            {"glyph": "西", "label": "西"},
            {"glyph": "覀", "label": "西字头"},
        ],
    },
    {
        "key": "a", "zone": 1, "pos": "15", "zoneName": "一区·横", "keyName": "工", "level1": "工",
        "mnemonic": "工戈草头右框七",
        "radicals": [
            {"glyph": "工", "label": "工（键名）"},
            {"glyph": "戈", "label": "戈"},
            {"glyph": "艹", "label": "草字头"},
            {"glyph": "廿", "label": "廿（革/甘头）"},
            {"glyph": "匚", "label": "右框（区/医）"},
            {"glyph": "七", "label": "七"},
            {"glyph": "弋", "label": "弋"},
        ],
    },
    # 2区 竖 HJKLM
    {
        "key": "h", "zone": 2, "pos": "21", "zoneName": "二区·竖", "keyName": "目", "level1": "上",
        "mnemonic": "目具上止卜虎皮",
        "radicals": [
            {"glyph": "目", "label": "目（键名）"},
            {"glyph": "上", "label": "上"},
            {"glyph": "止", "label": "止"},
            {"glyph": "卜", "label": "卜"},
            {"glyph": "丨", "label": "单竖"},
            {"glyph": "⺫", "label": "具上横目"},
            {"glyph": "虍", "label": "虎字头"},
        ],
    },
    {
        "key": "j", "zone": 2, "pos": "22", "zoneName": "二区·竖", "keyName": "日", "level1": "是",
        "mnemonic": "日早两竖与虫依",
        "radicals": [
            {"glyph": "日", "label": "日（键名）"},
            {"glyph": "早", "label": "早"},
            {"glyph": "曰", "label": "曰"},
            {"glyph": "刂", "label": "立刀（两竖）"},
            {"glyph": "虫", "label": "虫"},
        ],
    },
    {
        "key": "k", "zone": 2, "pos": "23", "zoneName": "二区·竖", "keyName": "口", "level1": "中",
        "mnemonic": "口与川，字根稀",
        "radicals": [
            {"glyph": "口", "label": "口（键名）"},
            {"glyph": "川", "label": "川"},
        ],
    },
    {
        "key": "l", "zone": 2, "pos": "24", "zoneName": "二区·竖", "keyName": "田", "level1": "国",
        "mnemonic": "田甲方框四车力",
        "radicals": [
            {"glyph": "田", "label": "田（键名）"},
            {"glyph": "甲", "label": "甲"},
            {"glyph": "囗", "label": "大口框"},
            {"glyph": "四", "label": "四"},
            {"glyph": "罒", "label": "横四（罗头）"},
            {"glyph": "车", "label": "车"},
            {"glyph": "力", "label": "力"},
            {"glyph": "皿", "label": "皿字底"},
        ],
    },
    {
        "key": "m", "zone": 2, "pos": "25", "zoneName": "二区·竖", "keyName": "山", "level1": "同",
        "mnemonic": "山由贝，下框几",
        "radicals": [
            {"glyph": "山", "label": "山（键名）"},
            {"glyph": "由", "label": "由"},
            {"glyph": "贝", "label": "贝"},
            {"glyph": "冂", "label": "同字框（下框）"},
            {"glyph": "几", "label": "几"},
        ],
    },
    # 3区 撇 TREWQ
    {
        "key": "t", "zone": 3, "pos": "31", "zoneName": "三区·撇", "keyName": "禾", "level1": "和",
        "mnemonic": "禾竹一撇双人立，反文条头共三一",
        "radicals": [
            {"glyph": "禾", "label": "禾（键名）"},
            {"glyph": "竹", "label": "竹"},
            {"glyph": "⺮", "label": "竹字头"},
            {"glyph": "丿", "label": "单撇"},
            {"glyph": "彳", "label": "双人旁"},
            {"glyph": "攵", "label": "反文旁"},
            {"glyph": "夂", "label": "条头（折文）"},
        ],
    },
    {
        "key": "r", "zone": 3, "pos": "32", "zoneName": "三区·撇", "keyName": "白", "level1": "的",
        "mnemonic": "白手看头三二斤",
        "radicals": [
            {"glyph": "白", "label": "白（键名）"},
            {"glyph": "手", "label": "手"},
            {"glyph": "扌", "label": "提手旁"},
            {"glyph": "斤", "label": "斤"},
            {"glyph": "𠂉", "label": "气/年/牛头"},
            {"glyph": "牛", "label": "牛"},
        ],
    },
    {
        "key": "e", "zone": 3, "pos": "33", "zoneName": "三区·撇", "keyName": "月", "level1": "有",
        "mnemonic": "月彡（衫）乃用家衣底",
        "radicals": [
            {"glyph": "月", "label": "月（键名）"},
            {"glyph": "彡", "label": "三撇（衫）"},
            {"glyph": "乃", "label": "乃"},
            {"glyph": "用", "label": "用"},
            {"glyph": "舟", "label": "舟"},
            {"glyph": "𧘇", "label": "衣底（表/装）"},
            {"glyph": "且", "label": "且"},
            {"glyph": "豕", "label": "豕（家底）"},
        ],
    },
    {
        "key": "w", "zone": 3, "pos": "34", "zoneName": "三区·撇", "keyName": "人", "level1": "人",
        "mnemonic": "人和八，三四里",
        "radicals": [
            {"glyph": "人", "label": "人（键名）"},
            {"glyph": "亻", "label": "单人旁"},
            {"glyph": "八", "label": "八"},
            {"glyph": "癶", "label": "登字头"},
        ],
    },
    {
        "key": "q", "zone": 3, "pos": "35", "zoneName": "三区·撇", "keyName": "金", "level1": "我",
        "mnemonic": "金勺缺点无尾鱼，犬旁留儿一点夕，氏无七（妻）",
        "radicals": [
            {"glyph": "金", "label": "金（键名）"},
            {"glyph": "钅", "label": "金字旁"},
            {"glyph": "勹", "label": "勺缺点"},
            {"glyph": "⺈", "label": "鱼/角头"},
            {"glyph": "犭", "label": "反犬旁"},
            {"glyph": "儿", "label": "儿"},
            {"glyph": "夕", "label": "夕"},
            {"glyph": "氏", "label": "氏（无七）"},
        ],
    },
    # 4区 捺 YUIOP
    {
        "key": "y", "zone": 4, "pos": "41", "zoneName": "四区·捺", "keyName": "言", "level1": "主",
        "mnemonic": "言文方广在四一，高头一捺谁人去",
        "radicals": [
            {"glyph": "言", "label": "言（键名）"},
            {"glyph": "讠", "label": "言字旁"},
            {"glyph": "文", "label": "文"},
            {"glyph": "方", "label": "方"},
            {"glyph": "广", "label": "广"},
            {"glyph": "亠", "label": "高头（京字头）"},
            {"glyph": "丶", "label": "单点（一捺）"},
        ],
    },
    {
        "key": "u", "zone": 4, "pos": "42", "zoneName": "四区·捺", "keyName": "立", "level1": "产",
        "mnemonic": "立辛两点六门病",
        "radicals": [
            {"glyph": "立", "label": "立（键名）"},
            {"glyph": "辛", "label": "辛"},
            {"glyph": "冫", "label": "两点水"},
            {"glyph": "六", "label": "六"},
            {"glyph": "门", "label": "门"},
            {"glyph": "疒", "label": "病字旁"},
            {"glyph": "丬", "label": "将字旁"},
            {"glyph": "丷", "label": "倒八（关/前头）"},
        ],
    },
    {
        "key": "i", "zone": 4, "pos": "43", "zoneName": "四区·捺", "keyName": "水", "level1": "不",
        "mnemonic": "水旁兴头小倒立",
        "radicals": [
            {"glyph": "水", "label": "水（键名）"},
            {"glyph": "氵", "label": "三点水"},
            {"glyph": "⺍", "label": "兴/学字头"},
            {"glyph": "小", "label": "小"},
            {"glyph": "⺌", "label": "小字头（当/尚）"},
        ],
    },
    {
        "key": "o", "zone": 4, "pos": "44", "zoneName": "四区·捺", "keyName": "火", "level1": "为",
        "mnemonic": "火业头，四点米",
        "radicals": [
            {"glyph": "火", "label": "火（键名）"},
            {"glyph": "灬", "label": "四点底"},
            {"glyph": "米", "label": "米"},
            {"glyph": "业", "label": "业"},
        ],
    },
    {
        "key": "p", "zone": 4, "pos": "45", "zoneName": "四区·捺", "keyName": "之", "level1": "这",
        "mnemonic": "之宝盖，摘示衣",
        "radicals": [
            {"glyph": "之", "label": "之（键名）"},
            {"glyph": "辶", "label": "走之底"},
            {"glyph": "宀", "label": "宝盖头"},
            {"glyph": "冖", "label": "秃宝盖"},
            {"glyph": "廴", "label": "建字底"},
            {"glyph": "礻", "label": "示字旁"},
            {"glyph": "衤", "label": "衣字旁"},
        ],
    },
    # 5区 折 NBVCX
    {
        "key": "n", "zone": 5, "pos": "51", "zoneName": "五区·折", "keyName": "已", "level1": "民",
        "mnemonic": "已半巳满不出己，左框折尸心和羽",
        "radicals": [
            {"glyph": "已", "label": "已（键名）"},
            {"glyph": "己", "label": "己"},
            {"glyph": "巳", "label": "巳"},
            {"glyph": "乙", "label": "乙"},
            {"glyph": "乚", "label": "竖弯钩"},
            {"glyph": "尸", "label": "尸"},
            {"glyph": "心", "label": "心"},
            {"glyph": "忄", "label": "竖心旁"},
            {"glyph": "羽", "label": "羽"},
            {"glyph": "乛", "label": "横折钩（买头）"},
        ],
    },
    {
        "key": "b", "zone": 5, "pos": "52", "zoneName": "五区·折", "keyName": "子", "level1": "了",
        "mnemonic": "子了耳也框向上",
        "radicals": [
            {"glyph": "子", "label": "子（键名）"},
            {"glyph": "了", "label": "了"},
            {"glyph": "耳", "label": "耳"},
            {"glyph": "也", "label": "也"},
            {"glyph": "凵", "label": "下框向上（凶/出）"},
            {"glyph": "卩", "label": "单耳旁"},
            {"glyph": "阝", "label": "双耳旁"},
        ],
    },
    {
        "key": "v", "zone": 5, "pos": "53", "zoneName": "五区·折", "keyName": "女", "level1": "发",
        "mnemonic": "女刀九臼山朝西",
        "radicals": [
            {"glyph": "女", "label": "女（键名）"},
            {"glyph": "刀", "label": "刀"},
            {"glyph": "九", "label": "九"},
            {"glyph": "臼", "label": "臼"},
            {"glyph": "彐", "label": "山朝西（寻/雪）"},
            {"glyph": "巛", "label": "三拐（巡）"},
            {"glyph": "艮", "label": "艮（无点/跟右）"},
        ],
    },
    {
        "key": "c", "zone": 5, "pos": "54", "zoneName": "五区·折", "keyName": "又", "level1": "以",
        "mnemonic": "又巴马，丢矢矣",
        "radicals": [
            {"glyph": "又", "label": "又（键名）"},
            {"glyph": "巴", "label": "巴"},
            {"glyph": "马", "label": "马"},
            {"glyph": "厶", "label": "私字底（丢/台）"},
        ],
    },
    {
        "key": "x", "zone": 5, "pos": "55", "zoneName": "五区·折", "keyName": "纟", "level1": "经",
        "mnemonic": "慈母无心弓和匕，幼无力",
        "radicals": [
            {"glyph": "纟", "label": "纟（键名）"},
            {"glyph": "糸", "label": "糸"},
            {"glyph": "幺", "label": "幺（幼无力）"},
            {"glyph": "母", "label": "母"},
            {"glyph": "弓", "label": "弓"},
            {"glyph": "匕", "label": "匕"},
        ],
    },
]

ARTICLES = [
    {
        "id": "top500",
        "title": "现代汉语高频前 500 字",
        "category": "高频字词",
        "text": (
            "的一是了不在有个人这上中大为来我到出要以时和地们得可下对生也子就过能他会多发说而于自之用年行家方后作成开面事好小心前所道法如进着同经分定都然与本还其当起动已两点从问里主实天高去现长此三将无国全文理明日些看只公等十意正外想间把情者没重相那向知因样学应又手但信关使种见力名二处门并口么先位头回话很再由身入内第平被给次别几月真立新通少机打水果最部何安接报声才体今合性西你放表目加常做己老四件解路更走比总金管光工结提任东原便美及教难世至气神山数利书代直色场变记张必受交非服化求风度太万各算边王什快许连五活思该步海指物则女或完马强言条特命感清带认保望转传儿制干计民白住字它义车像反象题却流且即深近形取往系量论告息让决未花收满每华业南觉电空眼听远师元请容她军士百办语期北林识半夫客战院城候单音台死视领失司亲始极双令改功程爱德复切随李员离轻观青足落叫根怎持精送众影八首包准兴红达早尽故房引火站似找备调断设格消拉照布友整术石展紧据终周式举飞片虽易运笑云建谈界务写钱商乐推注越千微若约英集示呢待坐议乎留称品志黑存六造低江念产刻节尔吃势依图共曾响底装具喜严九况跟罗须显热病证刚治绝群市阳确究久除闻答段官政类黄武七支费父统"
        ),
    },
    {
        "id": "mid500",
        "title": "现代汉语高频中 500 字",
        "category": "高频字词",
        "text": (
            "查般斯倒突号树拿克初广奇愿欢希母香破谁致线急古既句京甚仍晚争游龙余护另器细木权星哪苦孩试朝阿队居害独讲错局男差参社换选止际假汉够诉资密案史较环投静宝专修室区料帮衣竟模脸善兵考规联团冷玉施派纪采历顾春责夜画惊银负续吗简章左块索酒值态按陈河巴冲阵境助角户乱呼灵脚继楼景怕停铁异谢否伤兰置医良承福科属围需退基右速适药怀击买素背岁土忙充排价质遇端列印贵疑露哥杀标招血礼弟亮齐穿脑委州某顺省讨尚维板散项状追笔副层沙养读习永草胡济执察归富座雨堂威忽苏船罪敢妇村著食导免温莫掌激慢托胜险寻守波雷沉秀职验靠楚略族藏丽渐刘仅肯担扬盘唐钟级毛营坚松皮供店饭范哈赶吧雪斗效临农味恶烟园烈配杂短卫跳孙曲封抓移顿律卖艺旧朋救防脱翻划迎痛校窗宣乡杨叶警限湖软掉财词压挥超屋秋跑忘馆暗班党宗坏技困登姐预耳席梦朱组旁份禁套亚益探康增诗戏伯晓含劳恩顶君庄谓付田毕纸研虚怪宁替犯灯优您姓例丝盖误架幸隐股毒娘占智佛床米凡介征彩演射祖欲束获舞圣伙梅普借私源镇睡缓升纳织歌宫概野醒夏互积街牌休摇洋败监骨批兄刀网率庭熟创访硬仁菜丁绿牛避阴拍雄秘缺卷姑尼油恐玩释遍握球降虑荣策肉妈迷检伸欧攻练育危厅啊睛摆茶勇判材抱亦妻吸喝趣嘴逐操午吉浪轮默毫冰珠"
        ),
    },
    {
        "id": "tail500",
        "title": "现代汉语高频后 500 字",
        "category": "高频字词",
        "text": (
            "鼓阶孔徐固偏陆诸遗爷述帝闭补编巨透弄尤鲁拥录吴墙货弱敌挑宽迹抽忍折输稳皇桌献蒙纷麻洗评挂童尊舍唯博剧乃混弹附迟敬杯鱼控塞剑厚佳测训牙洞淡盛县芳雅革款横累择乘刺载猛逃构赵杜庆途奔虎巧抗针徒圆闪谷绍聚额健诚鲜泪闲均序震仿缘戴婚篇亡奶忠烦赛闹协杰残懂丹柳妹映桥叹愈旅授享暴偷蓝氏寒宜弃丰延辈抢颜赞典冒眉烧厂唱径库川辞伴怒型纯贝票隔穷拜审伦悲柔启减页纵扫伟迫振瑞丈梁洲枪央触予孤缩洛损促番罢宋奋销幕犹锁珍抬陪妙摸峰劲镜沈夺昨哭讯貌谋泰侧贫扶阻贴申岸彼赏版抵泽插迅凭伊潮咱仙符宇肩尝递燕洁拒郎凝净遭仪薄卡末勒乌森诺呀壮忧沿惯丢季企壁惜婆袋朗零辛忆努舒枝凤灭韩胆灰旦孟陷俗绕疾瞧洪甲帐糊泛皆碰吹码奉箱倾胸堆狂仲圈冬餐厉腿尖括佩鬼欣垂跃港骗融撞塔紫荡敏郑赖滑允鸟课暂瓦祥染滚浮粗刑辆狗扑稍秦扎魂岛腾臣琴悉络摩措域冠竹殊豪呆萨旋喊寄悄倍祝剩督旗返召彻宾甘吐乔腰拔幅违详臂尺饮颗涉逼竞培惠亏叔伏唤鸡邻池怨奥侯骑漫拖俊尾恨贯凌兼询碎晨罚铺浓伍宿泉井繁粉绪筑恢匹尘辉魔仰董描距盗渡勤劝莲坦搭挺踪幽截荒恰慧邦颇焦醉废掩签丧灾鼻侵陶肃裁俱磨析奖匆瓶泥拾凉麦钢涌潜隆津搞蛋奈扰耐傅锦播墨偶捕惑飘屈鸣挤毁斜啦污赤慰饰锋覆汤寿跨羊航"
        ),
    },
    {
        "id": "phrases",
        "title": "日常高频词组精选（连打词组）",
        "category": "高频字词",
        "text": (
            "我们 你们 他们 自己 现在 已经 可以 因为 所以 但是 如果 虽然 然而 而且 或者 不过 只要 只有 需要 希望 应该 能够 必须 决定 准备 开始 结束 完成 进行 实现 提高 保持 坚持 改变 发现 理解 思考 分析 总结 解决 处理 确认 检查 调整 优化 记录 整理 学习 练习 工作 生活 时间 空间 情况 问题 方法 规律 习惯 经验 效率 速度 节奏 能力 基础 重点 关键 细节 过程 结果 方向 目标 计划 安排 任务 项目 内容 结构 功能 工具 系统 软件 网络 终端 脚本 数据 文件 目录 配置 环境 桌面 窗口 键盘 鼠标 屏幕 输入法 五笔字型 字根 简码 拆字 盲打 中国 北京 上海 广州 深圳 朋友 家人 同事 老师 同学 社会 国家 世界 历史 文化 科学 技术 经济 发展 未来 阳光 春风 清晨 夜晚 安静 温暖 清楚 明白 认真 仔细 耐心 稳定 流畅 顺利"
        ),
    },
    {
        "id": "bingdeng",
        "title": "冰灯（原版经典）",
        "category": "综合文章",
        "text": read_text("text.txt"),
    },
    {
        "id": "zaocha",
        "title": "浅谈广州早茶文化",
        "category": "综合文章",
        "text": read_text("text02.txt"),
    },
    {
        "id": "jianma",
        "title": "一级简码与键名字专项",
        "category": "专项训练",
        "text": (
            "一级简码与二十五键名字专项练习\n\n"
            "键名字练习：王土大木工，目日口田山，禾白月人金，言立水火之，已子女又丝。\n"
            "一级简码练习：一地在要工，上是中国同，和的有人我，主产不为这，民了发以经。\n\n"
            "连打句子：\n"
            "我们的中国是一个地大物博的国家，人民在这里工作和生活。同心协力，不发空言，以主业为本，为产业发展和民生改善而努力。\n"
            "大地上有一山一水，有白日和明月，有禾木和金石。我在这片土地上学习工科，要在实践中理解规律，经过长期积累，才能有所成就。"
        ),
    },
    {
        "id": "hard",
        "title": "86五笔难拆字与易错字特训",
        "category": "专项训练",
        "text": (
            "86五笔难拆字与易错字特训\n\n"
            "单字连打：凹凸武戊戈戒贼威感盛戚兜鼠龟臼舟卵留鼎衰丧夷秉肃承疑聚瓦罐熬曳腻卸象兼垂年舞再临考老者孝瓜爪皮飞九丸乃久乎。\n\n"
            "易错字语境练习：\n"
            "街头巷尾凹凸不平的石板路承载着岁月的记忆。古人用陶瓦和铜鼎盛水煮食，在帆船往来之间记录世事变迁。临摹字帖需要秉持耐心，不能敷衍了事，更不能半途而废。\n"
            "面对复杂局面时，切忌犹豫不决与畏缩不前。只要看清问题核心，戒骄戒躁，循序渐进地梳理细节，再难解的困局也能逐渐化解。看似繁琐的汉字拆解其实都有规律可循，多敲几遍便会豁然开朗。"
        ),
    },
    {
        "id": "chun",
        "title": "春（朱自清）",
        "category": "现代散文",
        "text": (
            "春\n\n"
            "盼望着，盼望着，东风来了，春天的脚步近了。\n\n"
            "一切都像刚睡醒的样子，欣欣然张开了眼。山朗润起来了，水涨起来了，太阳的脸红起来了。\n\n"
            "小草偷偷地从土里钻出来，嫩嫩的，绿绿的。园子里，田野里，瞧去，一大片一大片满是的。坐着，躺着，打两个滚，踢几脚球，赛几趟跑，捉几回迷藏。风轻悄悄的，草软绵绵的。\n\n"
            "桃树、杏树、梨树，你不让我，我不让你，都开满了花赶趟儿。红的像火，粉的像霞，白的像雪。花里带着甜味儿；闭了眼，树上仿佛已经满是桃儿、杏儿、梨儿。花下成千成百的蜜蜂嗡嗡地闹着，大小的蝴蝶飞来飞去。野花遍地是：杂样儿，有名字的，没名字的，散在草丛里，像眼睛，像星星，还眨呀眨的。\n\n"
            "“吹面不寒杨柳风”，不错的，像母亲的手抚摸着你。风里带来些新翻的泥土的气息，混着青草味儿，还有各种花的香，都在微微润湿的空气里酝酿。鸟儿将窠巢安在繁花嫩叶当中，高兴起来了，呼朋引伴地卖弄清脆的喉咙，唱出宛转的曲子，与轻风流水应和着。牛背上牧童的短笛，这时候也成天在嘹亮地响。\n\n"
            "雨是最寻常的，一下就是三两天。可别恼。看，像牛毛，像花针，像细丝，密密地斜织着，人家屋顶上全笼着一层薄烟。树叶子却绿得发亮，小草也青得逼你的眼。傍晚时候，上灯了，一点点黄晕的光，烘托出一片安静而和平的夜。乡下去，小路上，石桥边，撑起伞慢慢走着的人；还有地里工作的农夫，披着蓑，戴着笠的。他们的草屋，稀稀疏疏的，在雨里静默着。\n\n"
            "天上风筝渐渐多了，地上孩子也多了。城里乡下，家家户户，老老小小，他们也赶趟儿似的，一个个都出来了。舒活舒活筋骨，抖擞抖擞精神，各做各的一份事去。“一年之计在于春”，刚起头儿，有的是工夫，有的是希望。\n\n"
            "春天像刚落地的娃娃，从头到脚都是新的，他生长着。\n"
            "春天像小姑娘，花枝招展的，笑着，走着。\n"
            "春天像健壮的青年，有铁一般的胳膊和腰脚，他领着我们上前去。"
        ),
    },
    {
        "id": "taohua",
        "title": "桃花源记（陶渊明）",
        "category": "经典古文",
        "text": (
            "桃花源记\n\n"
            "晋太元中，武陵人捕鱼为业。缘溪行，忘路之远近。忽逢桃花林，夹岸数百步，中无杂树，芳草鲜美，落英缤纷。渔人甚异之，复前行，欲穷其林。\n\n"
            "林尽水源，便得一山，山有小口，仿佛若有光。便舍船，从口入。初极狭，才通人。复行数十步，豁然开朗。土地平旷，屋舍俨然，有良田、美池、桑竹之属。阡陌交通，鸡犬相闻。其中往来种作，男女衣着，悉如外人。黄发垂髫，并怡然自乐。\n\n"
            "见渔人，乃大惊，问所从来。具答之。便要还家，设酒杀鸡作食。村中闻有此人，咸来问讯。自云先世避秦时乱，率妻子邑人来此绝境，不复出焉，遂与外人间隔。问今是何世，乃不知有汉，无论魏晋。此人一一为具言所闻，皆叹惋。余人各复延至其家，皆出酒食。停数日，辞去。此中人语云：“不足为外人道也。”\n\n"
            "既出，得其船，便扶向路，处处志之。及郡下，诣太守，说如此。太守即遣人随其往，寻向所志，遂迷，不复得路。\n\n"
            "南阳刘子骥，高尚士也，闻之，欣然规往。未果，寻病终。后遂无问津者。"
        ),
    },
    {
        "id": "loushi_ailian",
        "title": "陋室铭与爱莲说",
        "category": "经典古文",
        "text": (
            "陋室铭\n\n"
            "山不在高，有仙则名。水不在深，有龙则灵。斯是陋室，惟吾德馨。苔痕上阶绿，草色入帘青。谈笑有鸿儒，往来无白丁。可以调素琴，阅金经。无丝竹之乱耳，无案牍之劳形。南阳诸葛庐，西蜀子云亭。孔子云：何陋之有？\n\n"
            "爱莲说\n\n"
            "水陆草木之花，可爱者甚蕃。晋陶渊明独爱菊。自李唐来，世人甚爱牡丹。予独爱莲之出淤泥而不染，濯清涟而不妖，中通外直，不蔓不枝，香远益清，亭亭净植，可远观而不可亵玩焉。\n\n"
            "予谓菊，花之隐逸者也；牡丹，花之富贵者也；莲，花之君子者也。噫！菊之爱，陶后鲜有闻。莲之爱，同予者何人？牡丹之爱，宜乎众矣。"
        ),
    },
    {
        "id": "work_essay",
        "title": "日常工作与工具效率随笔",
        "category": "现代实用",
        "text": (
            "日常工作与工具效率随笔\n\n"
            "在日常电脑办公和软件开发过程中，熟练掌握盲打与高效输入方法可以明显降低思考被打断的频率。无论是撰写技术文档、整理会议纪要、编写终端脚本，还是和同事实时沟通，流畅的文字输入都能让注意力集中在逻辑与内容本身，而不是反复低头寻找按键位置。\n\n"
            "学习一种新的输入方案时，最容易放弃的阶段往往是最初的一到两周。由于旧习惯已经形成稳固的条件反射，刚切换到新规则时打字速度会暂时下降，甚至每隔几个字就要停下来回忆编码。只要提前把规律最核心的字根口诀理顺，每天抽出十五分钟集中练习几百个高频字和常见词组，肌肉记忆很快就会建立起来。\n\n"
            "工具的价值在于长期稳定的积累。把练习工具部署到本地环境，断网也能随时打开复盘；记录每一次真实输入遇到的难字和易错点，定期回头巩固，很快就能从查图拆字过渡到行云流水地盲打输出。"
        ),
    },
]


def main() -> None:
    parser = argparse.ArgumentParser(description="Build offline wubi-data.js dataset.")
    parser.add_argument("--dict", help="Path to Rime wubi86.dict.yaml")
    args = parser.parse_args()

    dict_path = resolve_dict_path(args.dict)
    codes = load_wubi_codes(dict_path)
    cached_chars = load_cached_chars(CACHE_DIR)
    cached_set = set(cached_chars)

    print(f"Loaded {len(codes)} single-char Wubi entries from {dict_path}, {len(cached_chars)} cached GIFs.")
    for art in ARTICLES:
        cjk = {c for c in art["text"] if "\u4e00" <= c <= "\u9fff"}
        missing_cache = sorted(cjk - cached_set)
        missing_code = sorted(c for c in cjk if c not in codes)
        print(
            f"Article [{art['id']}] {art['title']}: "
            f"len={len(art['text'])}, unique_cjk={len(cjk)}, "
            f"missing_cache={len(missing_cache)} {missing_cache}, "
            f"missing_code={len(missing_code)} {missing_code}"
        )

    # Trim dictionary to cached chars + all standard chars used in texts/radicals? Keep all 20,913 for full user-paste coverage!
    payload = {
        "articles": ARTICLES,
        "keys": WUBI_KEYS,
        "cachedChars": "".join(cached_chars),
        "charCodes": codes,
    }

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        f.write("// Auto-generated offline dataset for 86 Wubi practice\n")
        f.write("window.WUBI_DATA = ")
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")

    print(f"Wrote {OUT_PATH} ({os.path.getsize(OUT_PATH)} bytes)")


if __name__ == "__main__":
    main()
