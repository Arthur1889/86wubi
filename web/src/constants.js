/** Shared constants, keyboard layout, Wubi rules, and storage keys. */

export const QWERTY_ROWS = [
	["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
	["a", "s", "d", "f", "g", "h", "j", "k", "l"],
	["z", "x", "c", "v", "b", "n", "m"],
];

export const WHITESPACE_SET = new Set([
	" ", "\b", "\t", "\n", "\v", "\f", "\r", "\"", "'", "\\",
	"\u0008", "\u0009", "\u000A", "\u000B", "\u000C", "\u000D",
	"\u0020", "\u0022", "\u0027", "\u005C", "\u00A0", "\u2028", "\u2029", "\uFEFF",
]);

export const STOP_CHARS =
	"'\"()[]{}<>.,:;!?*&^%$#@~`-_=+/\\|abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789，。、“”《》——！？：、‘’；（）【】";

export const PUNCT_SET = new Set(
	"'\"()[]{}<>.,:;!?*&^%$#@~`-_=+/\\|，。、“”《》——！？：、‘’；（）【】·…—"
);

export const DIRECT_PUNCT_MAP = {
	",": "，",
	".": "。",
	"?": "？",
	"!": "！",
	":": "：",
	";": "；",
	"(": "（",
	")": "）",
	"[": "【",
	"]": "】",
	"<": "《",
	">": "》",
	"\\": "、",
	"/": "、",
	"-": "—",
};

export const RADICAL_ALIASES = {
	g: ["王", "一", "五", "戋", "青", "青字头", "斜玉旁", "王字旁", "玉字旁"],
	f: ["土", "士", "二", "干", "十", "寸", "雨", "雨字头", "提土旁"],
	d: ["大", "犬", "三", "古", "石", "厂", "石字旁", "厂字头", "羊头"],
	s: ["木", "丁", "西", "木字旁", "西字头"],
	a: ["工", "戈", "艹", "草字头", "廿", "匚", "右框", "七", "弋"],
	h: ["目", "上", "止", "卜", "丨", "竖", "单竖", "虍", "虎字头", "目字旁"],
	j: ["日", "早", "曰", "刂", "立刀", "立刀旁", "虫", "日字旁", "虫字旁"],
	k: ["口", "川", "口字旁"],
	l: ["田", "甲", "囗", "大口框", "方框", "四", "罒", "车", "力", "皿", "车字旁", "皿字底"],
	m: ["山", "由", "贝", "冂", "同字框", "下框", "几", "山字旁", "贝字旁"],
	t: ["禾", "竹", "⺮", "竹字头", "丿", "撇", "单撇", "彳", "双人旁", "攵", "反文旁", "夂", "条头", "折文", "禾木旁"],
	r: ["白", "手", "扌", "提手", "提手旁", "斤", "牛", "牛字旁"],
	e: ["月", "彡", "三撇", "乃", "用", "舟", "且", "豕", "衣底", "月字旁", "舟字旁"],
	w: ["人", "亻", "单人旁", "八", "癶", "登字头"],
	q: ["金", "钅", "金字旁", "勹", "⺈", "鱼头", "犭", "反犬旁", "儿", "夕", "氏", "饣", "食字旁"],
	y: ["言", "讠", "言字旁", "文", "方", "广", "广字旁", "亠", "京字头", "高头", "丶", "点", "捺"],
	u: ["立", "辛", "冫", "两点水", "六", "门", "门字框", "疒", "病字旁", "丬", "将字旁", "丷", "倒八"],
	i: ["水", "氵", "三点水", "⺍", "兴字头", "学字头", "小", "⺌", "小字头"],
	o: ["火", "火字旁", "灬", "四点", "四点底", "米", "米字旁", "业"],
	p: ["之", "辶", "走之", "走之底", "走之旁", "宀", "宝盖", "宝盖头", "冖", "秃宝盖", "廴", "建字底", "礻", "示字旁", "衤", "衣字旁"],
	n: ["已", "己", "巳", "乙", "乚", "竖弯钩", "尸", "尸字头", "心", "心字底", "忄", "竖心", "竖心旁", "羽", "乛", "横折钩"],
	b: ["子", "子字旁", "了", "耳", "耳字旁", "也", "凵", "下框", "卩", "单耳旁", "阝", "双耳旁"],
	v: ["女", "女字旁", "刀", "九", "臼", "彐", "山朝西", "巛", "三拐", "艮"],
	c: ["又", "巴", "马", "马字旁", "厶", "私字底"],
	x: ["纟", "糸", "绞丝", "绞丝旁", "幺", "母", "弓", "弓字旁", "匕"],
};

export const CS_ID_MATRIX = [
	{ stroke: "1 · 横", cells: [
		{ code: "11 G", pos: "左右", ex: "什 WFH · 汀 ISH · 话 YTG" },
		{ code: "12 F", pos: "上下", ex: "宇 PGF · 寺 FFF · 志 FNF" },
		{ code: "13 D", pos: "杂合", ex: "天 GDI · 夫 FWI · 玉 GYI" },
	] },
	{ stroke: "2 · 竖", cells: [
		{ code: "21 H", pos: "左右", ex: "旧 HJG · 帅 JMH · 科 TUF" },
		{ code: "22 J", pos: "上下", ex: "卡 HHU · 肯 HEF · 岗 MQU" },
		{ code: "23 K", pos: "杂合", ex: "团 LFK · 围 LFH · 凶 QBK" },
	] },
	{ stroke: "3 · 撇", cells: [
		{ code: "31 T", pos: "左右", ex: "参 CDET · 须 EDMT · 彩 ESET" },
		{ code: "32 R", pos: "上下", ex: "看 RHF · 昏 QAJ · 音 UJJ" },
		{ code: "33 E", pos: "杂合", ex: "勿 QRQ · 厂 DGT · 广 YYT" },
	] },
	{ stroke: "4 · 捺", cells: [
		{ code: "41 Y", pos: "左右", ex: "仅 WCY · 汉 ICY · 叹 KCY" },
		{ code: "42 U", pos: "上下", ex: "突 PWDU · 尖 IDU · 灾 POU" },
		{ code: "43 I", pos: "杂合", ex: "太 DYI · 达 FPI · 义 YQI" },
	] },
	{ stroke: "5 · 折", cells: [
		{ code: "51 N", pos: "左右", ex: "吧 KCN · 切 AVN · 比 XXN" },
		{ code: "52 B", pos: "上下", ex: "元 FQB · 兄 KQB · 光 IQB" },
		{ code: "53 V", pos: "杂合", ex: "无 FQV · 电 JNV · 万 DNV" },
	] },
];

export const ZONE_NAMES = {
	1: "一区·横",
	2: "二区·竖",
	3: "三区·撇",
	4: "四区·捺",
	5: "五区·折",
};

export const IDLE_PAUSE_MS = 5000;
export const HESITATE_MIN_MS = 2800;
export const HESITATE_MAX_MS = 15000;
export const RANK_ARTICLE_IDS = [
	"top500",
	"mid500",
	"tail500",
	"hf_daily_fusion",
	"hf_work_fusion",
	"bingdeng",
	"chun",
];

export const STORAGE_KEYS = {
	mode: "wubi_mode",
	dark: "wubi_dark",
	fontSize: "wubi_font_size",
	inputMode: "wubi_input_mode",
	autoCommit4: "wubi_auto_commit4",
	inputDock: "wubi_input_dock",
	showArticleKb: "wubi_show_article_kb",
	customArticles: "wubi_custom_articles_v1",
	progress: "wubi_progress_v1",
	completed: "wubi_completed_v1",
	weakChars: "wubi_weak_chars_v1",
	weakDismissed: "wubi_weak_dismissed_v1",
	history: "wubi_history_v1",
	selectedArticle: "wubi_selected_article",
	showImg: "wubi_show_img",
	showCode: "wubi_show_code",
	skipPunct: "wubi_skip_punct",
	highlightPhrases: "wubi_highlight_phrases",
	showPhraseHint: "wubi_show_phrase_hint",
	customHfWords: "wubi_custom_hf_words_v1",
	syncProfile: "wubi_sync_profile_v1",
	stateUpdatedAt: "wubi_state_updated_at_v1",
	radicalScope: "wubi_radical_scope",
	radicalHint: "wubi_radical_hint",
	showKb: "wubi_show_kb",
	radicalMistakes: "wubi_radical_mistakes_v1",
	radicalItemStats: "wubi_radical_item_stats_v1",
	radicalUpdatedAt: "wubi_radical_updated_at_v1",
};
