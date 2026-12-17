function WubiApp() {
	const data = window.WUBI_DATA || { articles: [], keys: [], highFreqGroups: [], fusionSentences: [], cachedChars: "", charCodes: {} };
	const cachedSet = new Set(data.cachedChars || "");
	const keyMap = Object.fromEntries((data.keys || []).map(k => [k.key, k]));

	const whitespaceSet = new Set([
		" ", "\b", "\t", "\n", "\v", "\f", "\r", "\"", "'", "\\",
		"\u0008", "\u0009", "\u000A", "\u000B", "\u000C", "\u000D",
		"\u0020", "\u0022", "\u0027", "\u005C", "\u00A0", "\u2028", "\u2029", "\uFEFF"
	]);
	const stopChars = "'\"()[]{}<>.,:;!?*&^%$#@~`-_=+/\\|abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789，。、“”《》——！？：、‘’；（）【】";
	const punctSet = new Set("'\"()[]{}<>.,:;!?*&^%$#@~`-_=+/\\|，。、“”《》——！？：、‘’；（）【】·…—");

	const DIRECT_PUNCT_MAP = {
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

	const QWERTY_ROWS = [
		["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
		["a", "s", "d", "f", "g", "h", "j", "k", "l"],
		["z", "x", "c", "v", "b", "n", "m"]
	];

	const RADICAL_ALIASES = {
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
		x: ["纟", "糸", "绞丝", "绞丝旁", "幺", "母", "弓", "弓字旁", "匕"]
	};

	const IDLE_PAUSE_MS = 5000;
	const HESITATE_MIN_MS = 2800;
	const HESITATE_MAX_MS = 15000;

	function safeReadJson(key, fallback) {
		try {
			const raw = localStorage.getItem(key);
			return raw ? JSON.parse(raw) : fallback;
		} catch (_) {
			return fallback;
		}
	}

	function buildCharRankMap() {
		const rankMap = new Map();
		let rank = 1;
		for (const id of ["top500", "mid500", "tail500", "hf_daily_fusion", "hf_work_fusion", "bingdeng", "chun"]) {
			const art = (data.articles || []).find(a => a.id === id);
			if (!art) continue;
			for (const ch of art.text || "") {
				if (ch >= "\u4e00" && ch <= "\u9fff" && !rankMap.has(ch)) {
					rankMap.set(ch, rank++);
				}
			}
		}
		return rankMap;
	}

	const charRankMap = buildCharRankMap();

	return {
		mode: localStorage.getItem("wubi_mode") || "article",
		darkMode: localStorage.getItem("wubi_dark") === "1",
		fontSize: localStorage.getItem("wubi_font_size") || "md",
		focusMode: false,

		// Input engine & layout prefs
		inputMode: localStorage.getItem("wubi_input_mode") || "ime", // 'ime' | 'builtin'
		autoCommitUnique4: localStorage.getItem("wubi_auto_commit4") !== "0",
		inputDockMode: localStorage.getItem("wubi_input_dock") || "top", // 'top' | 'dock_top' | 'follow'
		showArticleKb: localStorage.getItem("wubi_show_article_kb") === "1",
		inputFocused: false,
		directBuffer: "",
		directError: "",
		directCodeMap: new Map(),
		charCollisionMap: new Map(),

		// Article mode state
		builtinArticles: data.articles || [],
		customArticles: safeReadJson("wubi_custom_articles_v1", []),
		progressMap: safeReadJson("wubi_progress_v1", {}),
		completedMap: safeReadJson("wubi_completed_v1", {}),
		weakCharsMap: safeReadJson("wubi_weak_chars_v1", {}),
		practiceHistory: safeReadJson("wubi_history_v1", []),
		currentArticleId: localStorage.getItem("wubi_selected_article") || (data.articles[0]?.id || "bingdeng"),
		target: "",
		progress: 0,
		inputtext: "",
		isComposing: false,
		showDecompImg: localStorage.getItem("wubi_show_img") !== "0",
		showCodeHint: localStorage.getItem("wubi_show_code") !== "0",
		skipPunct: localStorage.getItem("wubi_skip_punct") === "1",
		highlightPhrases: localStorage.getItem("wubi_highlight_phrases") !== "0",
		showPhraseHint: localStorage.getItem("wubi_show_phrase_hint") !== "0",

		// High-frequency word fusion state
		highFreqGroups: data.highFreqGroups || [],
		fusionSentences: data.fusionSentences || [],
		hfWordSet: new Set(),
		hfGroupMap: {},
		hfMaxLen: 2,
		articleTokens: [],
		charPhraseMap: {},
		articlePhraseStats: { totalOccurrences: 0, phraseCharCount: 0, cjkCharCount: 0, coveragePct: 0, uniquePhrases: [] },
		showPhraseList: false,
		showFusionPanel: false,
		showStatsPanel: false,
		fusionMode: "contextual",
		fusionSelectedGroupIds: (data.highFreqGroups || []).map(g => g.id),
		fusionCustomWords: localStorage.getItem("wubi_custom_hf_words_v1") || "",
		fusionTargetLength: 420,
		fusionBaseArticleId: (data.articles || []).find(a => a.id === "chun")?.id || (data.articles[0]?.id || ""),
		fusionError: "",

		// Custom article / editor drawer
		showEditor: false,
		editorTitle: "",
		editorContent: "",
		editorIsNew: false,
		editorError: "",

		// Typing speed & precision metrics for article mode
		sessionStartMs: 0,
		sessionEndMs: 0,
		activeAccumMs: 0,
		lastActiveTickMs: 0,
		lastCharEnterMs: 0,
		isTypingPaused: false,
		idleTickerId: null,
		sessionTyped: 0,
		sessionPhrasesTyped: 0,
		sessionPhraseChars: 0,
		sessionKeystrokes: 0,
		sessionBackspaces: 0,
		sessionWrongCount: 0,
		sessionWeakList: [],
		sessionCompletedRecorded: false,
		wpm: 0,
		moveTimerId: null,
		cursorErrFlash: false,
		cursorErrTimer: null,

		// Cloud sync state (homeserver SQLite)
		syncProfileId: localStorage.getItem("wubi_sync_profile_v1") || "default",
		stateUpdatedAt: Number(localStorage.getItem("wubi_state_updated_at_v1") || "0"),
		lastCloudPullMs: 0,
		syncStatus: "idle", // 'idle' | 'syncing' | 'synced' | 'offline'
		syncMessage: "",
		syncTimerId: null,
		importExportMsg: "",

		// Radical practice state
		radicalScope: localStorage.getItem("wubi_radical_scope") || "all",
		showRadicalHint: localStorage.getItem("wubi_radical_hint") !== "0",
		showKeyboardMap: localStorage.getItem("wubi_show_kb") !== "0",
		radicalPool: [],
		radicalMistakes: safeReadJson("wubi_radical_mistakes_v1", []),
		radicalItemStats: safeReadJson("wubi_radical_item_stats_v1", {}),
		currentPrompt: null,
		radicalState: "", // '', 'ok', 'err'
		radicalMessage: "",
		highlightKey: "",
		wrongKey: "",
		imeBlockedWarn: false,
		radicalStats: { correct: 0, total: 0, streak: 0, bestStreak: 0 },
		nextPromptTimer: null,

		// Radical & character lookup state
		lookupQuery: "",
		selectedLookupKey: "g",
		lookupToast: "",
		lookupToastTimer: null,

		// Cheatsheet (mnemonics & all brief codes) state
		cheatsheetSection: "all", // 'all' | 'rules' | 'l1' | 'l2' | 'l3'
		cheatsheetZone: "all", // 'all' | 1..5
		cheatsheetQuery: "",
		cheatsheetL2View: "grouped", // 'grouped' | 'matrix'
		cheatsheetL3Key: "g",
		cheatsheetL3Strict: false,
		cheatsheetL3Limit: 240,
		csZoneGroups: [],
		csLevel1: [],
		csLevel2All: [],
		csLevel2ByKey: {},
		csLevel2CellMap: new Map(),
		csLevel3All: [],
		csLevel3ByKey: {},
		csLevel3KeyCounts: {},
		csIdMatrix: [
			{ stroke: "1 · 横", cells: [
				{ code: "11 G", pos: "左右", ex: "好 VBG · 妈 VCG · 吐 KFG" },
				{ code: "12 F", pos: "上下", ex: "旦 JGF · 呈 KGF · 名 QKF" },
				{ code: "13 D", pos: "杂合", ex: "正 GHD · 自 THD · 且 EGD" },
			]},
			{ stroke: "2 · 竖", cells: [
				{ code: "21 H", pos: "左右", ex: "叶 KFH · 叮 KSH · 刊 FJH" },
				{ code: "22 J", pos: "上下", ex: "卓 HJJ · 草 AJJ · 旱 JFJ" },
				{ code: "23 K", pos: "杂合", ex: "开 GAK · 升 TAK · 进 FJPK" },
			]},
			{ stroke: "3 · 撇", cells: [
				{ code: "31 T", pos: "左右", ex: "杉 SET · 形 GAET · 珍 GWET" },
				{ code: "32 R", pos: "上下", ex: "少 ITR · 参 CDER" },
				{ code: "33 E", pos: "杂合", ex: "必 NTE" },
			]},
			{ stroke: "4 · 捺/点", cells: [
				{ code: "41 Y", pos: "左右", ex: "汉 ICY · 沐 ISY" },
				{ code: "42 U", pos: "上下", ex: "只 KWU · 岁 MQU · 呆 KSU" },
				{ code: "43 I", pos: "杂合", ex: "国 LGYI · 这 YPI · 困 LSI" },
			]},
			{ stroke: "5 · 折", cells: [
				{ code: "51 N", pos: "左右", ex: "吧 KCN · 切 AVN · 比 XXN" },
				{ code: "52 B", pos: "上下", ex: "元 FQB · 兄 KQB · 光 IQB" },
				{ code: "53 V", pos: "杂合", ex: "无 FQV · 电 JNV · 万 DNV" },
			]},
		],

		qwertyRows: QWERTY_ROWS,

		init() {
			this.applyDarkClass();
			const legacyTarget = localStorage.getItem("target");
			if (legacyTarget && this.customArticles.length === 0) {
				const matched = this.builtinArticles.find(a => a.text === legacyTarget.trim());
				if (!matched) {
					const legacyId = "custom_legacy";
					this.customArticles.push({
						id: legacyId,
						title: "此前自定义文章",
						category: "自定义文章",
						text: legacyTarget
					});
					this.progressMap[legacyId] = Number(localStorage.getItem("progress")) || 0;
					localStorage.setItem("wubi_custom_articles_v1", JSON.stringify(this.customArticles));
					localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
				}
				localStorage.removeItem("target");
				localStorage.removeItem("progress");
			}

			this.rebuildHfIndex();
			this.rebuildDirectEngineIndex();
			this.buildCheatsheetIndex();
			this.loadArticle(this.currentArticleId);
			this.rebuildRadicalPool();
			this.pullCloudState();

			window.addEventListener("resize", () => {
				if (this.mode === "article") {
					this.triggerMoveInputBox();
				}
			});
			window.addEventListener("keydown", e => {
				if (e.key === "Escape" && this.focusMode) {
					this.focusMode = false;
					this.$nextTick(() => this.triggerMoveInputBox());
				}
			});
			document.addEventListener("visibilitychange", () => {
				if (document.visibilityState === "visible") {
					const now = Date.now();
					const recentlyTyping = this.lastActiveTickMs > 0 && (now - this.lastActiveTickMs < 15000);
					if (!recentlyTyping && now - this.lastCloudPullMs > 30000) {
						this.pullCloudState();
					}
				}
			});
		},

		applyDarkClass() {
			document.body.classList.toggle("dark", this.darkMode);
		},

		toggleDark() {
			this.darkMode = !this.darkMode;
			localStorage.setItem("wubi_dark", this.darkMode ? "1" : "0");
			this.applyDarkClass();
			this.touchLocalState();
		},

		toggleFocusMode() {
			this.focusMode = !this.focusMode;
			if (this.focusMode) {
				this.showEditor = false;
				this.showFusionPanel = false;
				this.showPhraseList = false;
				this.showStatsPanel = false;
			}
			this.$nextTick(() => {
				this.triggerMoveInputBox();
				this.focusArticleInput();
			});
		},

		setMode(nextMode) {
			this.mode = nextMode;
			localStorage.setItem("wubi_mode", nextMode);
			this.imeBlockedWarn = false;
			if (nextMode === "article") {
				this.$nextTick(() => {
					this.triggerMoveInputBox();
					this.focusArticleInput();
				});
			} else {
				this.stopIdleTicker();
			}
		},

		setInputMode(modeVal) {
			this.inputMode = modeVal === "builtin" ? "builtin" : "ime";
			localStorage.setItem("wubi_input_mode", this.inputMode);
			this.directBuffer = "";
			this.directError = "";
			this.inputtext = "";
			this.touchLocalState();
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		setInputDockMode(dockVal) {
			this.inputDockMode = (dockVal === "dock_top" || dockVal === "follow") ? dockVal : "top";
			localStorage.setItem("wubi_input_dock", this.inputDockMode);
			this.touchLocalState();
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		setFontSize(sz) {
			this.fontSize = sz;
			localStorage.setItem("wubi_font_size", sz);
			this.touchLocalState();
			this.$nextTick(() => this.triggerMoveInputBox());
		},

		togglePref(prop, storageKey) {
			this[prop] = !this[prop];
			localStorage.setItem(storageKey, this[prop] ? "1" : "0");
			if (prop === "skipPunct" && this.skipPunct) {
				this.advanceSkippable();
				if (this.sessionTyped >= 1 && this.isArticleFinished() && !this.sessionCompletedRecorded) {
					this.markArticleCompleted();
				}
			}
			this.touchLocalState();
			this.$nextTick(() => this.triggerMoveInputBox());
		},

		getAllArticles() {
			return [...this.builtinArticles, ...this.customArticles];
		},

		getCurrentArticle() {
			return this.getAllArticles().find(a => a.id === this.currentArticleId) || this.builtinArticles[0];
		},

		isCustomCurrent() {
			return this.customArticles.some(a => a.id === this.currentArticleId);
		},

		formatArticleOption(art) {
			const rec = this.completedMap[art.id];
			const prefix = rec && rec.count > 0 ? "✓ " : "";
			const suffix = rec && rec.count > 0 ? ` (${rec.count}次)` : "";
			return `${prefix}[${art.category}] ${art.title}${suffix}`;
		},

		isArticleFinished() {
			return this.target.length > 0 && this.progress >= this.target.length;
		},

		getNextArticle() {
			const all = this.getAllArticles();
			if (!all.length) return null;
			const idx = all.findIndex(a => a.id === this.currentArticleId);
			return all[(idx + 1) % all.length];
		},

		getSessionDurationSec() {
			if (!this.sessionStartMs) return 0;
			let ms = this.activeAccumMs;
			if (!this.isTypingPaused && this.lastActiveTickMs > 0 && !this.isArticleFinished()) {
				const tail = Date.now() - this.lastActiveTickMs;
				if (tail > 0 && tail <= IDLE_PAUSE_MS) ms += tail;
			}
			return Math.max(1, Math.round(ms / 1000));
		},

		getSessionKeyRate() {
			const sec = this.getSessionDurationSec();
			if (!sec || !this.sessionKeystrokes) return "--";
			return `${(this.sessionKeystrokes / sec).toFixed(1)} 键/秒`;
		},

		getSessionCharLen() {
			if (!this.sessionTyped || !this.sessionKeystrokes) return "--";
			return `${(this.sessionKeystrokes / this.sessionTyped).toFixed(2)} 键/字`;
		},

		getSessionAccuracy() {
			const total = this.sessionTyped + this.sessionWrongCount + this.sessionBackspaces;
			if (!this.sessionTyped && total <= 0) return null;
			return Math.max(0, Math.min(100, Math.round((this.sessionTyped / Math.max(1, total)) * 100)));
		},

		getTypingLevelMeta(wpmVal) {
			const w = Number(wpmVal) || 0;
			if (w <= 0) return { level: 0, tier: "待测水平", nextTarget: 20, progress: 0 };
			if (w < 20) return { level: 1, tier: "Lv.1 · 字根初识", nextTarget: 20, progress: Math.max(10, Math.round((w / 20) * 100)) };
			if (w < 40) return { level: 2, tier: "Lv.2 · 拆字进阶", nextTarget: 40, progress: Math.round(((w - 20) / 20) * 100) };
			if (w < 60) return { level: 3, tier: "Lv.3 · 熟练盲打", nextTarget: 60, progress: Math.round(((w - 40) / 20) * 100) };
			if (w < 85) return { level: 4, tier: "Lv.4 · 高效高手", nextTarget: 85, progress: Math.round(((w - 60) / 25) * 100) };
			return { level: 5, tier: "Lv.5 · 极速大师", nextTarget: 100, progress: 100 };
		},

		getPhraseHitRatio() {
			const possible = this.articlePhraseStats?.phraseCharCount || 0;
			if (!possible || !this.sessionPhraseChars) return "--";
			return `${Math.min(100, Math.round((this.sessionPhraseChars / possible) * 100))}%`;
		},

		formatDuration(sec) {
			if (!sec || sec <= 0) return "--";
			const m = Math.floor(sec / 60);
			const s = sec % 60;
			return m > 0 ? `${m}分${s}秒` : `${s}秒`;
		},

		getCompletionRecord() {
			return this.completedMap[this.currentArticleId] || null;
		},

		startIdleTicker() {
			if (this.idleTickerId) return;
			this.idleTickerId = setInterval(() => {
				if (!this.sessionStartMs || this.isArticleFinished() || this.mode !== "article") {
					this.stopIdleTicker();
					return;
				}
				if (this.lastActiveTickMs > 0 && Date.now() - this.lastActiveTickMs > IDLE_PAUSE_MS) {
					this.isTypingPaused = true;
				}
			}, 1000);
		},

		stopIdleTicker() {
			if (this.idleTickerId) {
				clearInterval(this.idleTickerId);
				this.idleTickerId = null;
			}
		},

		recordTypingActivity(now) {
			if (!this.sessionStartMs) {
				this.sessionStartMs = now;
				this.activeAccumMs = 0;
				this.startIdleTicker();
			}
			if (this.lastActiveTickMs > 0) {
				const delta = now - this.lastActiveTickMs;
				if (delta > 0 && delta <= IDLE_PAUSE_MS) {
					this.activeAccumMs += delta;
				} else if (delta > IDLE_PAUSE_MS) {
					this.activeAccumMs += 400; // brief resume beat after idle pause
				}
			}
			this.lastActiveTickMs = now;
			this.isTypingPaused = false;
		},

		markArticleCompleted() {
			if (!this.target.length || this.sessionCompletedRecorded) return;
			if (!this.sessionEndMs && this.sessionStartMs) {
				this.sessionEndMs = Date.now();
			}
			this.stopIdleTicker();
			this.progress = this.target.length;
			this.progressMap[this.currentArticleId] = this.progress;
			localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
			this.sessionCompletedRecorded = true;

			const prev = this.completedMap[this.currentArticleId] || { count: 0, bestWpm: 0 };
			const dur = this.getSessionDurationSec();
			const currWpm = this.wpm || prev.lastWpm || 0;
			const acc = this.getSessionAccuracy();
			const possiblePhrase = this.articlePhraseStats?.phraseCharCount || 0;
			const phraseRatio = possiblePhrase && this.sessionPhraseChars
				? Math.min(100, Math.round((this.sessionPhraseChars / possiblePhrase) * 100))
				: 0;

			this.completedMap[this.currentArticleId] = {
				count: (prev.count || 0) + 1,
				lastWpm: currWpm,
				bestWpm: Math.max(prev.bestWpm || 0, this.wpm || 0),
				lastAccuracy: acc,
				bestAccuracy: acc !== null ? Math.max(prev.bestAccuracy || 0, acc) : (prev.bestAccuracy ?? null),
				lastDurationSec: dur,
				lastAt: new Date().toISOString(),
			};
			localStorage.setItem("wubi_completed_v1", JSON.stringify(this.completedMap));

			const art = this.getCurrentArticle();
			this.practiceHistory.unshift({
				id: this.currentArticleId,
				title: art ? art.title : this.currentArticleId,
				wpm: currWpm,
				keyRate: this.sessionKeystrokes && dur ? Number((this.sessionKeystrokes / dur).toFixed(1)) : 0,
				charLen: this.sessionTyped && this.sessionKeystrokes ? Number((this.sessionKeystrokes / this.sessionTyped).toFixed(2)) : 0,
				accuracy: acc,
				typedChars: this.sessionTyped || this.target.length,
				backspaces: this.sessionBackspaces,
				wrongCount: this.sessionWrongCount,
				phraseRatio,
				durationSec: dur,
				phrasesTyped: this.sessionPhrasesTyped,
				weakCount: this.sessionWeakList.length,
				ts: Date.now(),
			});
			this.practiceHistory = this.practiceHistory.slice(0, 200);
			localStorage.setItem("wubi_history_v1", JSON.stringify(this.practiceHistory));
			this.touchLocalState(true);
		},

		goToNextArticle() {
			if (this.isArticleFinished() && !this.sessionCompletedRecorded) {
				this.markArticleCompleted();
			}
			const next = this.getNextArticle();
			if (next) {
				this.loadArticle(next.id);
			}
		},

		loadArticle(id) {
			const art = this.getAllArticles().find(a => a.id === id) || this.builtinArticles[0];
			if (!art) return;
			this.stopIdleTicker();
			this.currentArticleId = art.id;
			localStorage.setItem("wubi_selected_article", art.id);
			this.target = art.text;
			this.progress = Math.min(Number(this.progressMap[art.id]) || 0, this.target.length);
			this.inputtext = "";
			this.directBuffer = "";
			this.directError = "";
			this.sessionStartMs = 0;
			this.sessionEndMs = 0;
			this.activeAccumMs = 0;
			this.lastActiveTickMs = 0;
			this.lastCharEnterMs = 0;
			this.isTypingPaused = false;
			this.sessionTyped = 0;
			this.sessionPhrasesTyped = 0;
			this.sessionPhraseChars = 0;
			this.sessionKeystrokes = 0;
			this.sessionBackspaces = 0;
			this.sessionWrongCount = 0;
			this.sessionWeakList = [];
			this.sessionCompletedRecorded = this.progress >= this.target.length && (this.completedMap[art.id]?.count || 0) > 0;
			this.wpm = 0;
			this.showEditor = false;
			this.showFusionPanel = false;
			this.analyzeTargetPhrases();
			this.advanceSkippable();
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		saveProgress() {
			this.progressMap[this.currentArticleId] = this.progress;
			localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
			this.touchLocalState();
		},

		isSpaceChar(ch) {
			return !ch || whitespaceSet.has(ch);
		},

		isStopWord(ch) {
			return !ch || stopChars.indexOf(ch) > -1;
		},

		isCjk(ch) {
			return Boolean(ch && ch >= "\u4e00" && ch <= "\u9fff");
		},

		hasCachedGif(ch) {
			return Boolean(ch && cachedSet.has(ch));
		},

		getCharCodes(ch) {
			return (data.charCodes && data.charCodes[ch]) || [];
		},

		getCharStandardCodes(ch) {
			const raw = this.getCharCodes(ch);
			const standard = raw.filter(c => !c.startsWith("z"));
			return standard.length ? standard : raw;
		},

		getCharFullCode(ch) {
			const list = this.getCharStandardCodes(ch);
			return list.length ? list[list.length - 1] : "";
		},

		getPhraseCode(word) {
			const chars = Array.from(word || "");
			if (chars.length < 2) return "";
			const codes = chars.map(ch => this.getCharFullCode(ch));
			if (codes.some(c => !c)) return "";
			if (chars.length === 2) {
				return (codes[0].slice(0, 2) + codes[1].slice(0, 2)).slice(0, 4);
			}
			if (chars.length === 3) {
				return (codes[0][0] + codes[1][0] + codes[2].slice(0, 2)).slice(0, 4);
			}
			return (codes[0][0] + codes[1][0] + codes[2][0] + codes[chars.length - 1][0]).slice(0, 4);
		},

		parseCustomWordList(raw) {
			const tokens = String(raw || "").split(/[\s,，、;；|]+/);
			const seen = new Set();
			const out = [];
			for (const t of tokens) {
				const w = t.trim();
				if (w.length < 2 || seen.has(w)) continue;
				if (!Array.from(w).every(ch => this.isCjk(ch))) continue;
				seen.add(w);
				out.push(w);
			}
			return out;
		},

		rebuildHfIndex() {
			const wordSet = new Set();
			const groupMap = {};
			let maxLen = 2;
			for (const grp of this.highFreqGroups) {
				for (const w of grp.words || []) {
					wordSet.add(w);
					if (!groupMap[w]) groupMap[w] = grp.name;
					if (w.length > maxLen) maxLen = w.length;
				}
			}
			for (const w of this.parseCustomWordList(this.fusionCustomWords)) {
				wordSet.add(w);
				if (!groupMap[w]) groupMap[w] = "自定义高频词";
				if (w.length > maxLen) maxLen = w.length;
			}
			this.hfWordSet = wordSet;
			this.hfGroupMap = groupMap;
			this.hfMaxLen = maxLen;
		},

		rebuildDirectEngineIndex() {
			const codeMap = new Map();
			const collisionMap = new Map();

			const addEntry = (code, entry) => {
				if (!code) return;
				if (!codeMap.has(code)) codeMap.set(code, []);
				const arr = codeMap.get(code);
				if (!arr.some(e => e.text === entry.text)) {
					arr.push(entry);
				}
			};

			for (const [ch, rawList] of Object.entries(data.charCodes || {})) {
				const list = rawList.filter(c => !c.startsWith("z"));
				const codes = list.length ? list : rawList;
				const rank = charRankMap.get(ch) || 99999;
				codes.forEach((code, idx) => {
					const isShortest = idx === 0;
					addEntry(code, { text: ch, isPhrase: false, rank, isShortest });
					if (!collisionMap.has(code)) collisionMap.set(code, []);
					collisionMap.get(code).push({ text: ch, rank, isShortest });
				});
			}

			for (const word of this.hfWordSet) {
				const code = this.getPhraseCode(word);
				if (code) {
					addEntry(code, { text: word, isPhrase: true, rank: 150, isShortest: false });
				}
			}

			for (const [, arr] of codeMap.entries()) {
				arr.sort((a, b) => {
					if (a.isShortest !== b.isShortest) return a.isShortest ? -1 : 1;
					if (a.isPhrase !== b.isPhrase) return a.isPhrase ? -1 : 1;
					return a.rank - b.rank;
				});
			}
			for (const [, arr] of collisionMap.entries()) {
				arr.sort((a, b) => (a.isShortest !== b.isShortest ? (a.isShortest ? -1 : 1) : a.rank - b.rank));
			}

			this.directCodeMap = codeMap;
			this.charCollisionMap = collisionMap;
		},

		getDirectCandidates() {
			const buf = (this.directBuffer || "").toLowerCase();
			if (!buf) return [];
			if (!buf.includes("z")) {
				return (this.directCodeMap.get(buf) || []).slice(0, 9);
			}
			const pattern = new RegExp(`^${buf.replace(/z/g, "[a-y]")}$`);
			const merged = [];
			const seen = new Set();
			for (const [code, entries] of this.directCodeMap.entries()) {
				if (!pattern.test(code)) continue;
				for (const item of entries) {
					if (seen.has(item.text)) continue;
					seen.add(item.text);
					merged.push({ ...item, matchedCode: code });
					if (merged.length >= 24) break;
				}
				if (merged.length >= 24) break;
			}
			merged.sort((a, b) => a.rank - b.rank);
			return merged.slice(0, 9);
		},

		analyzeTargetPhrases() {
			const text = this.target || "";
			const tokens = [];
			const charMap = {};
			const freq = new Map();
			let plainBuf = "";
			let plainStart = 0;
			let totalOccurrences = 0;
			let phraseCharCount = 0;
			let cjkCharCount = 0;

			for (let idx = 0; idx < text.length; idx++) {
				if (this.isCjk(text[idx])) cjkCharCount += 1;
			}

			const flushPlain = endIdx => {
				if (!plainBuf) return;
				tokens.push({ text: plainBuf, start: plainStart, end: endIdx, isPhrase: false, code: "" });
				plainBuf = "";
			};

			let i = 0;
			while (i < text.length) {
				let matched = "";
				const upper = Math.min(this.hfMaxLen, text.length - i);
				for (let len = upper; len >= 2; len--) {
					const sub = text.slice(i, i + len);
					if (this.hfWordSet.has(sub)) {
						matched = sub;
						break;
					}
				}
				if (matched) {
					flushPlain(i);
					const code = this.getPhraseCode(matched);
					const tok = {
						text: matched,
						start: i,
						end: i + matched.length,
						isPhrase: true,
						code,
						groupName: this.hfGroupMap[matched] || "高频词汇",
					};
					tokens.push(tok);
					for (let j = tok.start; j < tok.end; j++) {
						charMap[j] = tok;
					}
					totalOccurrences += 1;
					phraseCharCount += matched.length;
					if (!freq.has(matched)) {
						freq.set(matched, { word: matched, code, count: 0, firstIndex: i, groupName: tok.groupName });
					}
					freq.get(matched).count += 1;
					i += matched.length;
				} else {
					if (!plainBuf) plainStart = i;
					plainBuf += text[i];
					i += 1;
				}
			}
			flushPlain(text.length);

			const uniquePhrases = Array.from(freq.values()).sort(
				(a, b) => b.count - a.count || a.firstIndex - b.firstIndex
			);
			const coveragePct = cjkCharCount ? Math.min(100, Math.round((phraseCharCount / cjkCharCount) * 100)) : 0;
			this.articleTokens = tokens;
			this.charPhraseMap = charMap;
			this.articlePhraseStats = { totalOccurrences, phraseCharCount, cjkCharCount, coveragePct, uniquePhrases };
		},

		getActivePhrase() {
			if (this.progress >= this.target.length) return null;
			return this.charPhraseMap[this.progress] || null;
		},

		getActivePhraseProgressText(phrase) {
			if (!phrase) return "";
			return `第 ${this.progress - phrase.start + 1}/${phrase.end - phrase.start} 字`;
		},

		getActiveKeyGuide() {
			if (this.isArticleFinished()) return { keys: [], stepIdx: -1, label: "" };
			const phrase = this.showPhraseHint ? this.getActivePhrase() : null;
			if (phrase && phrase.code && this.progress === phrase.start) {
				const keys = Array.from(phrase.code);
				const stepIdx = this.inputMode === "builtin" ? Math.min(this.directBuffer.length, keys.length - 1) : 0;
				return { keys, stepIdx, label: `词组「${phrase.text}」四码：${phrase.code.toUpperCase()}` };
			}
			const ch = this.getCurrentChar();
			if (!this.isCjk(ch)) return { keys: [], stepIdx: -1, label: "" };
			const codes = this.getCharStandardCodes(ch);
			const full = codes.length ? codes[codes.length - 1] : "";
			if (!full) return { keys: [], stepIdx: -1, label: "" };
			const keys = Array.from(full);
			const stepIdx = this.inputMode === "builtin" ? Math.min(this.directBuffer.length, keys.length - 1) : 0;
			return { keys, stepIdx, label: `单字「${ch}」编码：${codes.join(" / ").toUpperCase()}` };
		},

		getCurrentCharClass() {
			const active = this.getActivePhrase();
			let cls = active && this.highlightPhrases ? "char-current hf-word hf-active" : "char-current";
			if (this.inputDockMode === "top" && !this.inputFocused) cls += " cursor-blurred";
			if (this.cursorErrFlash) cls += " char-err";
			return cls;
		},

		flashCursorError() {
			this.cursorErrFlash = true;
			if (this.cursorErrTimer) clearTimeout(this.cursorErrTimer);
			this.cursorErrTimer = setTimeout(() => {
				this.cursorErrFlash = false;
				this.cursorErrTimer = null;
			}, 260);
		},

		getCurrentCharTitle() {
			const active = this.getActivePhrase();
			if (!active || !this.highlightPhrases) return "";
			return active.code ? `词组「${active.text}」· 五笔：${active.code}` : `词组「${active.text}」`;
		},

		getSegments(isDone) {
			const p = this.progress;
			const rangeStart = isDone ? 0 : Math.min(this.target.length, p + 1);
			const rangeEnd = isDone ? p : this.target.length;
			if (rangeStart >= rangeEnd) return [];
			const active = this.progress < this.target.length ? this.charPhraseMap[this.progress] : null;
			const baseCls = isDone ? "text-done" : "text-todo";
			const out = [];
			for (const tok of this.articleTokens) {
				if (tok.end <= rangeStart) continue;
				if (tok.start >= rangeEnd) break;
				const s = Math.max(tok.start, rangeStart);
				const e = Math.min(tok.end, rangeEnd);
				const slice = tok.text.slice(s - tok.start, e - tok.start);
				let cls = baseCls;
				let title = "";
				if (tok.isPhrase && this.highlightPhrases) {
					const isActive = active && active.start === tok.start;
					cls += isActive ? " hf-word hf-active" : " hf-word";
					title = tok.code ? `词组「${tok.text}」· 五笔：${tok.code}` : `词组「${tok.text}」`;
				}
				out.push({
					k: `${isDone ? "d" : "t"}_${tok.start}`,
					text: slice,
					cls,
					title,
				});
			}
			return out;
		},

		formatCharCodeHint(ch) {
			if (!ch) return "";
			const list = this.getCharStandardCodes(ch);
			if (!list.length) {
				return this.isCjk(ch) ? "字典未收录单字编码" : `直接输入字符：${ch}`;
			}
			const firstKey = list[0][0];
			const keyObj = keyMap[firstKey];
			const zoneTxt = keyObj ? `${keyObj.pos} ${firstKey.toUpperCase()}(${keyObj.keyName})` : firstKey.toUpperCase();
			const full = list[list.length - 1];
			const peers = (this.charCollisionMap.get(full) || []).filter(p => p.text !== ch).slice(0, 2).map(p => p.text);
			const peerTxt = peers.length ? ` · 同码(${peers.join("")})` : "";
			if (list.length === 1) {
				return `编码 ${list[0]} · 首键 ${zoneTxt}${peerTxt}`;
			}
			return `简码 ${list.slice(0, -1).join("/")} / 全码 ${full} · 首键 ${zoneTxt}${peerTxt}`;
		},

		getCurrentChar() {
			return this.target[this.progress] || "";
		},

		getTargetDone() {
			return this.target.substring(0, this.progress);
		},

		getTargetTodo() {
			return this.target.substring(this.progress);
		},

		getProgressPercent() {
			if (!this.target.length) return 100;
			return Math.min(100, Math.round((this.progress / this.target.length) * 100));
		},

		advanceSkippable() {
			while (this.progress < this.target.length) {
				const ch = this.target[this.progress];
				if (this.isSpaceChar(ch) || (this.skipPunct && punctSet.has(ch))) {
					this.progress += 1;
				} else {
					break;
				}
			}
			this.saveProgress();
		},

		isCaretActive() {
			if (this.inputMode === "builtin") {
				return Boolean(this.directBuffer);
			}
			return Boolean(this.isComposing || (this.inputtext && this.inputtext.length > 0));
		},

		focusArticleInput() {
			if (this.mode !== "article" || this.showEditor || this.showFusionPanel || this.showStatsPanel || this.isArticleFinished()) {
				return;
			}
			if (window.getSelection && window.getSelection().toString()) {
				return;
			}
			const elId = this.inputMode === "builtin" ? "directinput" : "inputtext";
			const el = document.getElementById(elId);
			if (el) {
				try {
					el.focus({ preventScroll: true });
				} catch (_) {
					el.focus();
				}
				this.moveInputBox();
			}
		},

		moveInputBox() {
			if (this.mode !== "article" || this.isArticleFinished()) return 0;
			const stage = document.getElementById("article-stage");
			const cursor = document.getElementById("cursor");
			const box = document.getElementById("inputbox");
			const dock = document.getElementById("hint-dock");
			if (!stage || !cursor || !box) return 0;

			const cursorRect = cursor.getBoundingClientRect();
			if (cursorRect.width <= 0 || cursorRect.height <= 0) return 0;

			const dockRect = (dock && dock.offsetHeight > 0) ? dock.getBoundingClientRect() : null;
			const boxSelfDocked = this.inputDockMode === "dock_top" && box.offsetHeight > 0;
			const boxRect = boxSelfDocked ? box.getBoundingClientRect() : null;
			const minTop = dockRect
				? dockRect.bottom + 4
				: (boxRect ? boxRect.bottom + 4 : 40);
			const bottomReserve = this.inputDockMode === "dock_top" ? 60 : 170;
			const bottomClearance = Math.max(minTop + 70, window.innerHeight - bottomReserve);

			if (!this.isComposing && (cursorRect.bottom > bottomClearance || cursorRect.top < minTop)) {
				cursor.scrollIntoView({ block: "center", behavior: "auto" });
			}
			if (this.inputDockMode === "dock_top") {
				box.style.left = "";
				box.style.top = "";
				return 1;
			}

			const updatedStageRect = stage.getBoundingClientRect();
			const updatedCursorRect = cursor.getBoundingClientRect();
			const rawLeft = updatedCursorRect.left - updatedStageRect.left;
			const isCaretTop = this.inputDockMode === "top";
			let rawTop = updatedCursorRect.bottom - updatedStageRect.top + (isCaretTop ? 4 : 6);

			const boxW = Math.max(box.offsetWidth || 0, isCaretTop ? 120 : 200);
			const maxLeft = Math.max(8, stage.clientWidth - boxW - 8);
			const clampedLeft = Math.max(8, Math.min(rawLeft, maxLeft));

			if (this.inputDockMode === "follow") {
				const boxH = box.offsetHeight || 160;
				const spaceBelow = window.innerHeight - updatedCursorRect.bottom;
				const spaceAbove = updatedCursorRect.top - 20;
				if (spaceBelow < boxH + 16 && spaceAbove > spaceBelow && updatedCursorRect.top - updatedStageRect.top >= boxH + 10) {
					rawTop = updatedCursorRect.top - updatedStageRect.top - boxH - 6;
				}
			}

			box.style.left = `${Math.round(clampedLeft)}px`;
			box.style.top = `${Math.round(rawTop)}px`;
			return Math.round(clampedLeft) * 10007 + Math.round(rawTop);
		},

		scheduleMoveInputBox() {
			this.$nextTick(() => {
				this.moveInputBox();
				if (typeof requestAnimationFrame === "function") {
					requestAnimationFrame(() => this.moveInputBox());
				}
			});
		},

		triggerMoveInputBox() {
			if (this.moveTimerId) {
				clearInterval(this.moveTimerId);
			}
			let lastHash = this.moveInputBox();
			let sameCount = 0;
			this.moveTimerId = setInterval(() => {
				const currHash = this.moveInputBox();
				sameCount = currHash === lastHash ? sameCount + 1 : 0;
				lastHash = currHash;
				if (sameCount >= 8) {
					clearInterval(this.moveTimerId);
					this.moveTimerId = null;
				}
			}, 40);
		},

		recordWeakTarget(pos, reason = "error") {
			const ch = this.target[pos];
			if (!this.isCjk(ch)) return;
			const phrase = this.charPhraseMap[pos];
			const token = phrase && phrase.text ? phrase.text : ch;
			if (!this.sessionWeakList.includes(token)) {
				this.sessionWeakList = [...this.sessionWeakList, token];
			}
			const prev = this.weakCharsMap[token] || { count: 0, lastAt: "" };
			this.weakCharsMap[token] = {
				count: (prev.count || 0) + (reason === "error" ? 2 : 1),
				lastAt: new Date().toISOString(),
			};
			localStorage.setItem("wubi_weak_chars_v1", JSON.stringify(this.weakCharsMap));
			this.touchLocalState();
		},

		decayWeakTarget(pos) {
			const ch = this.target[pos];
			if (!this.isCjk(ch)) return;
			const phrase = this.charPhraseMap[pos];
			const token = phrase && phrase.text ? phrase.text : ch;
			let changed = false;
			for (const candidate of [token, ch]) {
				const rec = this.weakCharsMap[candidate];
				if (rec && rec.count > 0) {
					const nextCount = rec.count - 1;
					if (nextCount <= 0) {
						delete this.weakCharsMap[candidate];
					} else {
						this.weakCharsMap[candidate] = { ...rec, count: nextCount };
					}
					changed = true;
				}
			}
			if (changed) {
				localStorage.setItem("wubi_weak_chars_v1", JSON.stringify(this.weakCharsMap));
				this.touchLocalState();
			}
		},

		applyTypedText(str) {
			if (this.isArticleFinished()) return "";
			const now = Date.now();
			const waitMs = this.lastCharEnterMs > 0 ? (now - this.lastCharEnterMs) : 0;
			if (waitMs >= HESITATE_MIN_MS && waitMs <= HESITATE_MAX_MS && this.isCjk(this.getCurrentChar())) {
				this.recordWeakTarget(this.progress, "hesitate");
			}

			let unmatched = "";
			let matchedNow = 0;
			const matchedPositions = [];
			for (let i = 0; i < str.length; i++) {
				const ch = str[i];
				if (this.progress < this.target.length && this.target[this.progress] === ch) {
					matchedPositions.push(this.progress);
					this.progress += 1;
					matchedNow += 1;
					this.advanceSkippable();
				} else {
					unmatched += ch;
					this.sessionWrongCount += 1;
					this.recordWeakTarget(this.progress, "error");
				}
			}

			if (unmatched.length > 0) {
				this.flashCursorError();
			} else if (matchedNow > 0 && (this.currentArticleId === "custom_weak_drill" || (waitMs > 0 && waitMs < 1800))) {
				for (const mPos of matchedPositions) {
					this.decayWeakTarget(mPos, this.currentArticleId === "custom_weak_drill" ? "drill" : "fluent");
				}
			}

			if (matchedNow > 0 || unmatched.length > 0) {
				this.recordTypingActivity(now);
			}
			if (matchedNow > 0) {
				this.lastCharEnterMs = now;
				this.sessionTyped += matchedNow;
				if (matchedNow >= 2) {
					this.sessionPhrasesTyped += 1;
					this.sessionPhraseChars += matchedNow;
				}
				const elapsedMin = Math.max(this.activeAccumMs / 60000, 0.05);
				if (this.sessionTyped >= 2 || this.isArticleFinished()) {
					this.wpm = Math.round(this.sessionTyped / elapsedMin);
				}
				if (this.isArticleFinished()) {
					this.sessionEndMs = now;
					this.stopIdleTicker();
					if (!this.sessionCompletedRecorded) {
						this.markArticleCompleted();
					}
					this.$nextTick(() => {
						const card = document.querySelector(".article-complete-card");
						if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
					});
				}
			}

			if (!this.sessionCompletedRecorded) {
				this.saveProgress();
			}
			this.scheduleMoveInputBox();
			return unmatched;
		},

		onTextChanged() {
			if (this.isArticleFinished()) {
				this.inputtext = "";
				return;
			}
			this.inputtext = this.applyTypedText(this.inputtext || "");
		},

		onCompositionStart() {
			this.isComposing = true;
			this.recordTypingActivity(Date.now());
			this.scheduleMoveInputBox();
		},

		onImeKeydown(e) {
			if (e.key === "Backspace") {
				this.sessionBackspaces += 1;
				return;
			}
			if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key && (e.key.length === 1 || e.key === "Process")) {
				this.recordTypingActivity(Date.now());
			}
			if (!this.isComposing && e.key && e.key !== "Tab" && e.key !== "Escape") {
				this.moveInputBox();
			}
		},

		commitDirectCandidate(idx) {
			const cands = this.getDirectCandidates();
			const picked = cands[idx];
			if (!picked) {
				this.directError = "无此候选";
				this.sessionWrongCount += 1;
				this.recordWeakTarget(this.progress, "error");
				this.flashCursorError();
				this.directBuffer = "";
				this.scheduleMoveInputBox();
				return;
			}
			this.directError = "";
			const unmatched = this.applyTypedText(picked.text);
			if (unmatched) {
				this.directError = `误输入「${unmatched}」，目标「${this.getCurrentChar()}」`;
			}
			this.directBuffer = "";
		},

		onBuiltinKeydown(e) {
			if (this.mode !== "article" || this.inputMode !== "builtin" || this.isArticleFinished()) return;
			if (e.ctrlKey || e.altKey || e.metaKey) return;

			if (e.key === "Tab") {
				e.preventDefault();
				this.togglePref("showCodeHint", "wubi_show_code");
				if (this.showCodeHint) {
					this.recordWeakTarget(this.progress, "hint");
				}
				return;
			}
			if (e.key === "Escape") {
				e.preventDefault();
				if (this.directBuffer) {
					this.directBuffer = "";
					this.directError = "";
					this.sessionBackspaces += 1;
					this.scheduleMoveInputBox();
				}
				return;
			}
			if (e.key === "Backspace") {
				e.preventDefault();
				this.sessionBackspaces += 1;
				this.directError = "";
				if (this.directBuffer.length > 0) {
					this.directBuffer = this.directBuffer.slice(0, -1);
					this.scheduleMoveInputBox();
				}
				return;
			}
			if (e.key === " ") {
				e.preventDefault();
				if (this.directBuffer) {
					this.commitDirectCandidate(0);
				}
				return;
			}
			if (/^[1-9]$/.test(e.key)) {
				e.preventDefault();
				if (this.directBuffer) {
					this.commitDirectCandidate(Number(e.key) - 1);
				} else {
					this.sessionKeystrokes += 1;
					const rem = this.applyTypedText(e.key);
					if (rem) this.directError = `误输入「${rem}」`;
				}
				return;
			}

			const lower = (e.key || "").toLowerCase();
			if (/^[a-z]$/.test(lower) && e.key === lower) {
				e.preventDefault();
				this.directError = "";
				this.sessionKeystrokes += 1;
				this.recordTypingActivity(Date.now());
				if (this.directBuffer.length >= 4) {
					this.commitDirectCandidate(0);
					if (this.isArticleFinished()) return;
				}
				this.directBuffer += lower;
				if (this.directBuffer.length === 4 && this.autoCommitUnique4 && !this.directBuffer.includes("z")) {
					const cands = this.getDirectCandidates();
					if (cands.length === 1) {
						this.commitDirectCandidate(0);
					}
				}
				this.scheduleMoveInputBox();
				return;
			}

			// Punctuation, uppercase English, or digits when buffer is empty
			if (e.key.length === 1) {
				e.preventDefault();
				this.sessionKeystrokes += 1;
				if (this.directBuffer) {
					this.commitDirectCandidate(0);
					if (this.isArticleFinished()) return;
				}
				const targetCh = this.getCurrentChar();
				let mapped = e.key;
				if (e.key === `"` && (targetCh === "“" || targetCh === "”")) mapped = targetCh;
				else if (e.key === `'` && (targetCh === "‘" || targetCh === "’")) mapped = targetCh;
				else if (DIRECT_PUNCT_MAP[e.key] && targetCh !== e.key) mapped = DIRECT_PUNCT_MAP[e.key];
				const rem = this.applyTypedText(mapped);
				this.directError = rem ? `误输入「${rem}」，目标「${this.getCurrentChar()}」` : "";
			}
		},

		onEnterKey() {
			if (!this.isComposing) {
				this.inputtext = "";
			}
		},

		jumpProgress() {
			this.progress = Math.max(0, Math.min(Number(this.progress) || 0, this.target.length));
			if (this.progress < this.target.length) {
				this.sessionCompletedRecorded = false;
				this.sessionEndMs = 0;
			}
			this.directBuffer = "";
			this.advanceSkippable();
			this.scheduleMoveInputBox();
		},

		resetProgress() {
			this.stopIdleTicker();
			this.progress = 0;
			this.inputtext = "";
			this.directBuffer = "";
			this.directError = "";
			this.sessionStartMs = 0;
			this.sessionEndMs = 0;
			this.activeAccumMs = 0;
			this.lastActiveTickMs = 0;
			this.lastCharEnterMs = 0;
			this.isTypingPaused = false;
			this.sessionTyped = 0;
			this.sessionPhrasesTyped = 0;
			this.sessionPhraseChars = 0;
			this.sessionKeystrokes = 0;
			this.sessionBackspaces = 0;
			this.sessionWrongCount = 0;
			this.sessionWeakList = [];
			this.sessionCompletedRecorded = this.progress >= this.target.length && (this.completedMap[art.id]?.count || 0) > 0;
			this.wpm = 0;
			this.advanceSkippable();
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		togglePhraseList() {
			this.showPhraseList = !this.showPhraseList;
			if (this.showPhraseList) this.showStatsPanel = false;
			this.$nextTick(() => this.triggerMoveInputBox());
		},

		toggleFusionPanel() {
			this.showFusionPanel = !this.showFusionPanel;
			if (this.showFusionPanel) {
				this.showEditor = false;
				this.showStatsPanel = false;
				this.fusionError = "";
			}
			this.$nextTick(() => this.triggerMoveInputBox());
		},

		toggleStatsPanel() {
			this.showStatsPanel = !this.showStatsPanel;
			if (this.showStatsPanel) {
				this.showFusionPanel = false;
				this.showEditor = false;
				this.showPhraseList = false;
			}
			this.$nextTick(() => this.triggerMoveInputBox());
		},

		selectAllFusionGroups(selected) {
			this.fusionSelectedGroupIds = selected ? this.highFreqGroups.map(g => g.id) : [];
			this.fusionError = "";
		},

		toggleFusionGroup(id) {
			this.fusionError = "";
			if (this.fusionSelectedGroupIds.includes(id)) {
				this.fusionSelectedGroupIds = this.fusionSelectedGroupIds.filter(x => x !== id);
			} else {
				this.fusionSelectedGroupIds = [...this.fusionSelectedGroupIds, id];
			}
		},

		onCustomHfWordsChange() {
			this.fusionError = "";
			localStorage.setItem("wubi_custom_hf_words_v1", this.fusionCustomWords || "");
			this.rebuildHfIndex();
			this.rebuildDirectEngineIndex();
			this.analyzeTargetPhrases();
			this.touchLocalState();
			this.scheduleMoveInputBox();
		},

		jumpToPhrase(word) {
			if (!word || !this.target) return;
			let idx = this.target.indexOf(word, this.progress + 1);
			if (idx < 0) idx = this.target.indexOf(word, 0);
			if (idx < 0) return;
			this.progress = idx;
			if (this.progress < this.target.length) {
				this.sessionCompletedRecorded = false;
				this.sessionEndMs = 0;
			}
			this.directBuffer = "";
			this.saveProgress();
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		fillFusionFromArticle() {
			const topWords = this.articlePhraseStats.uniquePhrases.slice(0, 24).map(p => p.word);
			if (!topWords.length) return;
			this.fusionCustomWords = topWords.join(" ");
			this.onCustomHfWordsChange();
			this.showPhraseList = false;
			this.showFusionPanel = true;
			this.showEditor = false;
			this.fusionError = "";
			this.$nextTick(() => {
				this.triggerMoveInputBox();
				if (this.$refs.fusionPanel && typeof this.$refs.fusionPanel.scrollIntoView === "function") {
					this.$refs.fusionPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
				}
				if (this.$refs.fusionCustomInput) {
					this.$refs.fusionCustomInput.focus();
				}
			});
		},

		generateReinforceFromArticle() {
			const topWords = this.articlePhraseStats.uniquePhrases.slice(0, 24).map(p => p.word);
			if (!topWords.length) return;
			const curr = this.getCurrentArticle();
			const baseTitle = curr ? curr.title : "当前篇目";
			this.fusionCustomWords = topWords.join(" ");
			this.onCustomHfWordsChange();
			const paras = this.pickFusionParagraphs(topWords, topWords, 380);
			const title = `高频强化 · ${baseTitle}`;
			const body = `${title}\n\n${paras.join("\n\n")}`;
			this.saveGeneratedFusionArticle(title, body);
		},

		generateWeakDrillFromSession(useGlobal = false) {
			const pool = !useGlobal && this.sessionWeakList.length
				? [...this.sessionWeakList]
				: this.getTopWeakTokens(18).map(item => item.token);
			if (!pool.length) return;
			const paras = this.pickFusionParagraphs(pool, pool, 340);
			const title = `生疏字词特训（${pool.slice(0, 4).join("·")}${pool.length > 4 ? "等" : ""}）`;
			const body = `${title}\n\n${paras.join("\n\n")}`;
			this.showStatsPanel = false;
			this.saveGeneratedFusionArticle(title, body);
		},

		buildWeavingSentence(batch, idx) {
			const [w1, w2, w3] = batch;
			if (batch.length >= 3) {
				const frames = [
					`在日常练习与实际应用中，我们要先理解「${w1}」的拆字编码，再结合「${w2}」和「${w3}」反复巩固输入节奏。`,
					`当需要快速处理「${w1}」相关内容时，把「${w2}」与「${w3}」直接看清打准，能够有效减少卡顿次数。`,
					`今天重点围绕「${w1}」、「${w2}」和「${w3}」开展文章融合训练，做到眼中有词、手下出码、流畅自然。`,
				];
				return frames[idx % frames.length];
			}
			if (batch.length === 2) {
				const frames = [
					`只要把「${w1}」与「${w2}」的五笔编码记牢，遇到这类高频出现的内容就能直接顺利上屏。`,
					`在实际写作与工作场景中，「${w1}」和「${w2}」出现频率很高，值得专门放在段落里多加巩固。`,
				];
				return frames[idx % frames.length];
			}
			return `针对重点字词「${w1}」，建议结合上下文反复敲击巩固，强化手型记忆与输入连贯性。`;
		},

		collectFusionTargets() {
			this.onCustomHfWordsChange();
			const customList = this.parseCustomWordList(this.fusionCustomWords);
			const selectedSet = new Set(customList);
			for (const grp of this.highFreqGroups) {
				if (this.fusionSelectedGroupIds.includes(grp.id)) {
					for (const w of grp.words || []) selectedSet.add(w);
				}
			}
			return { customList, allTargets: Array.from(selectedSet) };
		},

		pickFusionParagraphs(allTargets, customList, charBudget) {
			const targetSet = new Set(allTargets);
			const customSet = new Set(customList);
			const remaining = new Set(allTargets);
			const candidates = this.fusionSentences.map((s, i) => ({ s, i, r: Math.random() }));
			const chosen = [];
			let totalLen = 0;

			while (candidates.length > 0 && totalLen < charBudget) {
				let bestIdx = -1;
				let bestScore = -1;
				for (let idx = 0; idx < candidates.length; idx++) {
					const sent = candidates[idx].s;
					let score = 0;
					for (const w of remaining) {
						if (sent.includes(w)) {
							score += customSet.has(w) ? 5 : 1;
						}
					}
					if (score === 0) {
						for (const w of targetSet) {
							if (sent.includes(w)) score += 0.15;
						}
					}
					score += candidates[idx].r * 0.35;
					if (score > bestScore) {
						bestScore = score;
						bestIdx = idx;
					}
				}
				if (bestIdx < 0 || bestScore <= 0.35) break;
				const picked = candidates.splice(bestIdx, 1)[0].s;
				chosen.push(picked);
				totalLen += picked.length;
				for (const w of Array.from(remaining)) {
					if (picked.includes(w)) remaining.delete(w);
				}
			}

			const uncoveredCustom = customList.filter(w => !chosen.some(s => s.includes(w)));
			for (let i = 0; i < uncoveredCustom.length; i += 3) {
				chosen.push(this.buildWeavingSentence(uncoveredCustom.slice(i, i + 3), i));
			}

			if (chosen.length === 0 && allTargets.length > 0) {
				const shuffled = [...allTargets].sort(() => Math.random() - 0.5).slice(0, 18);
				for (let i = 0; i < shuffled.length; i += 3) {
					chosen.push(this.buildWeavingSentence(shuffled.slice(i, i + 3), i));
				}
			}

			const paragraphs = [];
			for (let i = 0; i < chosen.length; i += 3) {
				paragraphs.push(chosen.slice(i, i + 3).join(""));
			}
			return paragraphs;
		},

		saveGeneratedFusionArticle(title, body) {
			const newId = `custom_hf_${Date.now()}`;
			this.customArticles.push({
				id: newId,
				title,
				category: "高频融合",
				text: body,
			});
			this.currentArticleId = newId;
			this.progressMap[newId] = 0;
			localStorage.setItem("wubi_custom_articles_v1", JSON.stringify(this.customArticles));
			localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
			this.showFusionPanel = false;
			this.fusionError = "";
			this.touchLocalState(true);
			this.loadArticle(newId);
		},

		generateFusionArticle() {
			const { customList, allTargets } = this.collectFusionTargets();
			if (allTargets.length === 0) {
				this.fusionError = "请至少勾选一个高频词库，或输入至少一个 2 字以上的中文词语。";
				return;
			}
			this.fusionError = "";

			let title = "";
			let body = "";
			if (this.fusionMode === "interleave") {
				const base = this.getAllArticles().find(a => a.id === this.fusionBaseArticleId) || this.builtinArticles[0];
				if (!base) return;
				const rawParas = (base.text || "").split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
				const insertCount = Math.max(1, Math.min(rawParas.length, 4));
				const fusionParas = this.pickFusionParagraphs(allTargets, customList, insertCount * 130);
				const merged = [];
				let fIdx = 0;
				for (let i = 0; i < rawParas.length; i++) {
					merged.push(rawParas[i]);
					if (fIdx < fusionParas.length && (i === 0 || i % 2 === 1)) {
						merged.push(`【高频词融合强化】${fusionParas[fIdx]}`);
						fIdx += 1;
					}
				}
				while (fIdx < fusionParas.length) {
					merged.push(`【高频词融合强化】${fusionParas[fIdx]}`);
					fIdx += 1;
				}
				title = `高频融合 · ${base.title}`;
				body = merged.join("\n\n");
			} else {
				const budget = Math.max(200, Math.min(900, Number(this.fusionTargetLength) || 420));
				const paras = this.pickFusionParagraphs(allTargets, customList, budget);
				title = customList.length
					? `高频词定制融合（${customList.slice(0, 3).join("·")}${customList.length > 3 ? "等" : ""}）`
					: `高频词汇随机融合练习（${paras.join("").length} 字）`;
				body = `${title}\n\n${paras.join("\n\n")}`;
			}

			this.saveGeneratedFusionArticle(title, body);
		},

		openEditor(asNew) {
			if (this.showEditor && this.editorIsNew === asNew) {
				this.showEditor = false;
				this.$nextTick(() => this.triggerMoveInputBox());
				return;
			}
			this.showFusionPanel = false;
			this.showStatsPanel = false;
			this.editorError = "";
			const curr = this.getCurrentArticle();
			this.editorIsNew = asNew;
			if (asNew) {
				this.editorTitle = "";
				this.editorContent = "";
			} else {
				this.editorTitle = curr ? curr.title : "自定义文章";
				this.editorContent = this.target;
			}
			this.showEditor = true;
			this.$nextTick(() => {
				if (this.$refs.editorTextarea) this.$refs.editorTextarea.focus();
			});
		},

		saveCustomArticle() {
			const cleanText = (this.editorContent || "").trim();
			if (!cleanText) {
				this.editorError = "请先粘贴或输入练习正文内容。";
				if (this.$refs.editorTextarea) this.$refs.editorTextarea.focus();
				return;
			}
			this.editorError = "";
			const cleanTitle = (this.editorTitle || "").trim() || `自定义文章 ${this.customArticles.length + 1}`;

			if (!this.editorIsNew && this.isCustomCurrent()) {
				const idx = this.customArticles.findIndex(a => a.id === this.currentArticleId);
				if (idx > -1) {
					this.customArticles[idx] = {
						...this.customArticles[idx],
						title: cleanTitle,
						text: cleanText
					};
					this.progressMap[this.currentArticleId] = 0;
				}
			} else {
				const newId = `custom_${Date.now()}`;
				this.customArticles.push({
					id: newId,
					title: cleanTitle,
					category: "自定义文章",
					text: cleanText
				});
				this.currentArticleId = newId;
				this.progressMap[newId] = 0;
			}

			localStorage.setItem("wubi_custom_articles_v1", JSON.stringify(this.customArticles));
			localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
			this.showEditor = false;
			this.touchLocalState(true);
			this.loadArticle(this.currentArticleId);
		},

		deleteCurrentCustomArticle() {
			if (!this.isCustomCurrent()) return;
			const delId = this.currentArticleId;
			this.customArticles = this.customArticles.filter(a => a.id !== delId);
			delete this.progressMap[delId];
			delete this.completedMap[delId];
			localStorage.setItem("wubi_custom_articles_v1", JSON.stringify(this.customArticles));
			localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
			localStorage.setItem("wubi_completed_v1", JSON.stringify(this.completedMap));
			this.showEditor = false;
			this.touchLocalState(true);
			this.loadArticle(this.builtinArticles[0].id);
		},

		// --- Stats, Weak Words, Backup & Cloud Sync ---
		getTopWeakTokens(limit = 20) {
			return Object.entries(this.weakCharsMap || {})
				.map(([token, info]) => ({
					token,
					count: info?.count || 0,
					code: token.length >= 2 ? this.getPhraseCode(token) : this.getCharStandardCodes(token).join("/"),
				}))
				.filter(x => x.count > 0)
				.sort((a, b) => b.count - a.count)
				.slice(0, limit);
		},

		dismissWeakToken(token) {
			if (!token || !this.weakCharsMap[token]) return;
			delete this.weakCharsMap[token];
			this.sessionWeakList = this.sessionWeakList.filter(t => t !== token);
			localStorage.setItem("wubi_weak_chars_v1", JSON.stringify(this.weakCharsMap));
			this.touchLocalState(true);
		},

		clearWeakChars() {
			this.weakCharsMap = {};
			this.sessionWeakList = [];
			localStorage.setItem("wubi_weak_chars_v1", "{}");
			this.touchLocalState(true);
		},

		getRecentHistory(limit = 14) {
			return [...(this.practiceHistory || [])].slice(0, limit).reverse();
		},

		getMaxHistoryWpm() {
			const list = this.getRecentHistory(14);
			return Math.max(40, ...list.map(x => x.wpm || 0));
		},

		getTotalCompletedCount() {
			return Object.values(this.completedMap || {}).reduce((sum, v) => sum + (v?.count || 0), 0);
		},

		getBestOverallWpm() {
			return Math.max(0, ...Object.values(this.completedMap || {}).map(v => v?.bestWpm || 0));
		},

		getTypingSkillSummary() {
			const history = (this.practiceHistory || []).filter(h => h && typeof h.ts === "number");
			const validWpmList = history.filter(h => (h.wpm || 0) > 0);
			const recent5 = validWpmList.slice(0, 5);
			const prev5 = validWpmList.slice(5, 10);

			const avgWpm = recent5.length
				? Math.round(recent5.reduce((s, h) => s + (h.wpm || 0), 0) / recent5.length)
				: 0;
			const bestWpm = Math.max(this.getBestOverallWpm(), ...validWpmList.map(h => h.wpm || 0), 0);

			let trendText = "待积累更多对比成绩";
			let trendDir = "flat";
			if (recent5.length >= 2 && prev5.length >= 1) {
				const recentAvg = recent5.reduce((s, h) => s + (h.wpm || 0), 0) / recent5.length;
				const prevAvg = prev5.reduce((s, h) => s + (h.wpm || 0), 0) / prev5.length;
				const diff = Math.round(recentAvg - prevAvg);
				if (diff >= 3) {
					trendText = `↑ 近期提速 +${diff} 字/分`;
					trendDir = "up";
				} else if (diff <= -3) {
					trendText = `↓ 较前期波动 ${diff} 字/分`;
					trendDir = "down";
				} else {
					trendText = "→ 速度发挥平稳";
					trendDir = "flat";
				}
			}

			const accList = recent5.filter(h => typeof h.accuracy === "number");
			const avgAccuracy = accList.length
				? Math.round(accList.reduce((s, h) => s + h.accuracy, 0) / accList.length)
				: null;

			const charLenList = validWpmList.slice(0, 10).filter(h => (h.charLen || 0) > 0);
			const avgCharLen = charLenList.length
				? Number((charLenList.reduce((s, h) => s + h.charLen, 0) / charLenList.length).toFixed(2))
				: null;

			const keyRateList = validWpmList.slice(0, 10).filter(h => (h.keyRate || 0) > 0);
			const avgKeyRate = keyRateList.length
				? Number((keyRateList.reduce((s, h) => s + h.keyRate, 0) / keyRateList.length).toFixed(1))
				: null;

			const phraseRatioList = recent5.filter(h => (h.phraseRatio || 0) > 0);
			const avgPhraseRatio = phraseRatioList.length
				? Math.round(phraseRatioList.reduce((s, h) => s + h.phraseRatio, 0) / phraseRatioList.length)
				: null;

			let radCorrect = 0;
			let radWrong = 0;
			const zoneMistakeCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
			for (const st of Object.values(this.radicalItemStats || {})) {
				radCorrect += st?.correct || 0;
				radWrong += st?.wrong || 0;
			}
			for (const m of this.radicalMistakes || []) {
				if (m?.zone && zoneMistakeCounts[m.zone] !== undefined) {
					zoneMistakeCounts[m.zone] += 1;
				}
			}
			const radTotal = radCorrect + radWrong;
			const radAccuracy = radTotal > 0 ? Math.round((radCorrect / radTotal) * 100) : null;
			const weakestZoneEntry = Object.entries(zoneMistakeCounts)
				.filter(([, cnt]) => cnt > 0)
				.sort((a, b) => b[1] - a[1])[0] || null;
			const zoneNames = { "1": "一区·横", "2": "二区·竖", "3": "三区·撇", "4": "四区·捺", "5": "五区·折" };

			const weakCount = Object.keys(this.weakCharsMap || {}).length;
			const completedCount = this.getTotalCompletedCount();
			const refWpm = avgWpm || (this.sessionTyped >= 10 ? this.wpm : 0) || bestWpm;
			const meta = this.getTypingLevelMeta(refWpm);
			const gapToNext = refWpm > 0 && meta.level < 5 ? Math.max(1, meta.nextTarget - refWpm) : 0;

			const insights = [];
			if (completedCount === 0 && refWpm === 0) {
				insights.push("尚无完整交卷成绩；打完当前文章会自动打卡记录，并立即生成速度、准确率与段位评估。");
			} else {
				if (avgAccuracy !== null && avgAccuracy < 92) {
					insights.push(`近期干净准确率为 ${avgAccuracy}%（回改或误打偏多），建议适度放慢 10% 求稳，减少回改后速度会自然上涨。`);
				} else if (avgAccuracy !== null && avgAccuracy >= 97) {
					insights.push(`近期准确率高达 ${avgAccuracy}%，指法稳定性出色，可尝试看着词组提示提前预读连打。`);
				}
				if (avgPhraseRatio !== null && avgPhraseRatio < 45) {
					insights.push(`近期整词连打覆盖约 ${avgPhraseRatio}%，建议多用四码整词直接上屏、少逐字拆解以明显压低码长。`);
				} else if (avgPhraseRatio !== null && avgPhraseRatio >= 65) {
					insights.push(`高频词连打覆盖达 ${avgPhraseRatio}%，整词节奏运用非常熟练。`);
				}
				if (refWpm > 0 && meta.level < 3) {
					insights.push(`当前综合均速 ${refWpm} 字/分，距离「Lv.3 · 熟练盲打（40 字/分）」还差 ${Math.max(1, 40 - refWpm)} 字/分，推荐先练「一二级简码高密度短文」。`);
				} else if (refWpm >= 40 && meta.level === 3) {
					insights.push(`当前综合均速 ${refWpm} 字/分，距离「Lv.4 · 高效高手（60 字/分）」还差 ${gapToNext} 字/分，建议攻克高频生疏字并多练「高频融合」篇目。`);
				} else if (refWpm >= 60) {
					insights.push(`已进入高水平盲打梯队（均速 ${refWpm} 字/分，历史最高 ${bestWpm} 字/分），可挑战长篇《冰灯》《早茶文化》及难拆字特训。`);
				}
			}
			if (weakCount >= 5) {
				const topWeak = this.getTopWeakTokens(4).map(w => w.token).join("、");
				insights.push(`累计收录 ${weakCount} 个薄弱字词（如 ${topWeak}），可点击「生成生疏字词特训篇」集中扫盲。`);
			}
			if (weakestZoneEntry) {
				insights.push(`字根练习待巩固重点在「${zoneNames[weakestZoneEntry[0]]}」（错题 ${weakestZoneEntry[1]} 道）。`);
			}

			return {
				hasData: history.length > 0 || completedCount > 0 || refWpm > 0,
				tier: meta.level === 0 ? "待测水平（完成首篇即评定）" : meta.tier,
				level: meta.level,
				refWpm,
				avgWpm,
				bestWpm,
				nextTarget: meta.nextTarget,
				gapToNext,
				tierProgress: meta.progress,
				trendText,
				trendDir,
				avgAccuracy,
				avgCharLen,
				avgKeyRate,
				avgPhraseRatio,
				radAccuracy,
				radTotal,
				weakCount,
				completedCount,
				weakestZone: weakestZoneEntry ? Number(weakestZoneEntry[0]) : 0,
				weakestZoneName: weakestZoneEntry ? zoneNames[weakestZoneEntry[0]] : "",
				summaryLine: insights[0] || "保持每日练习与错题复盘，输入手感会越来越流畅。",
				insights,
			};
		},

		getSessionAssessment() {
			const overall = this.getTypingSkillSummary();
			const rec = this.getCompletionRecord();
			const acc = this.getSessionAccuracy();
			const currWpm = this.wpm || 0;
			const meta = this.getTypingLevelMeta(currWpm || overall.refWpm);
			const isNewBest = currWpm > 0 && rec && currWpm >= (rec.bestWpm || 0) && (rec.count || 0) >= 1;

			const notes = [];
			if (currWpm > 0) {
				if (isNewBest && (rec?.count || 0) > 1) {
					notes.push(`🏆 刷新本篇最佳纪录（${currWpm} 字/分）！`);
				} else if (overall.avgWpm > 0 && currWpm >= overall.avgWpm + 3) {
					notes.push(`比近期均速快 +${currWpm - overall.avgWpm} 字/分`);
				} else if (overall.avgWpm > 0 && currWpm <= overall.avgWpm - 5) {
					notes.push(`略低于近期均速 ${overall.avgWpm} 字/分（或含难字适应）`);
				}
			}
			if (acc !== null) {
				if (acc >= 97) notes.push(`准确率 ${acc}% 极稳`);
				else if (acc < 90) notes.push(`准确率 ${acc}%，减少回改可再提速`);
			}
			if (this.sessionWeakList.length > 0) {
				notes.push(`收集了 ${this.sessionWeakList.length} 个生疏字词，建议趁热特训`);
			}
			return {
				tier: meta.level > 0 ? meta.tier : overall.tier,
				level: meta.level || overall.level,
				accuracy: acc,
				isNewBest,
				note: notes.join(" · ") || overall.summaryLine,
				overallLine: overall.avgWpm > 0
					? `当前综合水平：${overall.tier}（近 ${Math.min(5, (this.practiceHistory || []).filter(h => (h?.wpm || 0) > 0).length)} 篇均速 ${overall.avgWpm} 字/分，历史最高 ${overall.bestWpm} 字/分）`
					: `已进入「${meta.tier}」阶段，继续积累几篇后将自动生成近期趋势对比。`,
			};
		},

		getStreakDays() {
			const days = new Set();
			for (const h of this.practiceHistory || []) {
				if (!h.ts) continue;
				const d = new Date(h.ts);
				days.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
			}
			for (const rec of Object.values(this.completedMap || {})) {
				if (rec?.lastAt) days.add(rec.lastAt.slice(0, 10));
			}
			if (!days.size) return 0;
			let streak = 0;
			const cursor = new Date();
			for (let i = 0; i < 365; i++) {
				const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
				if (days.has(key)) {
					streak += 1;
				} else if (i === 0) {
					// today not yet practiced; still check yesterday streak
				} else {
					break;
				}
				cursor.setDate(cursor.getDate() - 1);
			}
			return streak;
		},

		buildSyncPayload() {
			return {
				version: 1,
				updatedAt: this.stateUpdatedAt || Date.now(),
				customArticles: this.customArticles,
				progressMap: this.progressMap,
				completedMap: this.completedMap,
				weakCharsMap: this.weakCharsMap,
				practiceHistory: this.practiceHistory,
				fusionCustomWords: this.fusionCustomWords,
				radicalMistakes: this.radicalMistakes,
				radicalItemStats: this.radicalItemStats,
				prefs: {
					darkMode: this.darkMode,
					fontSize: this.fontSize,
					inputMode: this.inputMode,
					inputDockMode: this.inputDockMode,
					showArticleKb: this.showArticleKb,
				},
			};
		},

		mergeSyncPayload(remote) {
			if (!remote || typeof remote !== "object") return false;
			const remoteNewer = Number(remote.updatedAt || 0) > Number(this.stateUpdatedAt || 0);

			if (Array.isArray(remote.customArticles)) {
				const byId = new Map();
				for (const a of this.customArticles) byId.set(a.id, a);
				for (const a of remote.customArticles) {
					if (a && a.id && (!byId.has(a.id) || remoteNewer)) byId.set(a.id, a);
				}
				this.customArticles = Array.from(byId.values());
				localStorage.setItem("wubi_custom_articles_v1", JSON.stringify(this.customArticles));
			}

			if (remote.progressMap && typeof remote.progressMap === "object") {
				for (const [k, v] of Object.entries(remote.progressMap)) {
					if (!(k in this.progressMap) || remoteNewer) {
						this.progressMap[k] = Number(v) || 0;
					}
				}
				localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
			}

			if (remote.completedMap && typeof remote.completedMap === "object") {
				for (const [k, r] of Object.entries(remote.completedMap)) {
					const l = this.completedMap[k];
					if (!l) {
						this.completedMap[k] = r;
					} else {
						this.completedMap[k] = {
							count: Math.max(l.count || 0, r.count || 0),
							bestWpm: Math.max(l.bestWpm || 0, r.bestWpm || 0),
							lastWpm: (r.lastAt || "") > (l.lastAt || "") ? r.lastWpm : l.lastWpm,
							lastDurationSec: (r.lastAt || "") > (l.lastAt || "") ? r.lastDurationSec : l.lastDurationSec,
							lastAt: (r.lastAt || "") > (l.lastAt || "") ? r.lastAt : l.lastAt,
						};
					}
				}
				localStorage.setItem("wubi_completed_v1", JSON.stringify(this.completedMap));
			}

			if (remote.weakCharsMap && typeof remote.weakCharsMap === "object") {
				for (const [k, r] of Object.entries(remote.weakCharsMap)) {
					const l = this.weakCharsMap[k];
					if (!l || (r?.count || 0) > (l?.count || 0)) {
						this.weakCharsMap[k] = r;
					}
				}
				localStorage.setItem("wubi_weak_chars_v1", JSON.stringify(this.weakCharsMap));
			}

			if (Array.isArray(remote.practiceHistory)) {
				const seen = new Set();
				const merged = [];
				for (const h of [...this.practiceHistory, ...remote.practiceHistory]) {
					if (!h || !h.ts) continue;
					const key = `${h.ts}_${h.id}`;
					if (seen.has(key)) continue;
					seen.add(key);
					merged.push(h);
				}
				merged.sort((a, b) => b.ts - a.ts);
				this.practiceHistory = merged.slice(0, 200);
				localStorage.setItem("wubi_history_v1", JSON.stringify(this.practiceHistory));
			}

			if (typeof remote.fusionCustomWords === "string" && remote.fusionCustomWords && (!this.fusionCustomWords || remoteNewer)) {
				this.fusionCustomWords = remote.fusionCustomWords;
				localStorage.setItem("wubi_custom_hf_words_v1", this.fusionCustomWords);
				this.rebuildHfIndex();
				this.rebuildDirectEngineIndex();
				this.analyzeTargetPhrases();
			}

			if (Array.isArray(remote.radicalMistakes) && (!this.radicalMistakes.length || remoteNewer)) {
				const seenUid = new Set(this.radicalMistakes.map(m => m.uid));
				for (const m of remote.radicalMistakes) {
					if (m && m.uid && !seenUid.has(m.uid)) {
						this.radicalMistakes.push(m);
						seenUid.add(m.uid);
					}
				}
				localStorage.setItem("wubi_radical_mistakes_v1", JSON.stringify(this.radicalMistakes));
			}

			if (remote.radicalItemStats && typeof remote.radicalItemStats === "object") {
				for (const [uid, r] of Object.entries(remote.radicalItemStats)) {
					const l = this.radicalItemStats[uid];
					if (!l || ((r.correct || 0) + (r.wrong || 0)) > ((l.correct || 0) + (l.wrong || 0))) {
						this.radicalItemStats[uid] = r;
					}
				}
				localStorage.setItem("wubi_radical_item_stats_v1", JSON.stringify(this.radicalItemStats));
			}

			this.stateUpdatedAt = Math.max(this.stateUpdatedAt || 0, Number(remote.updatedAt || 0));
			localStorage.setItem("wubi_state_updated_at_v1", String(this.stateUpdatedAt));

			if (remote.prefs && typeof remote.prefs === "object" && remoteNewer) {
				const p = remote.prefs;
				if (typeof p.darkMode === "boolean") {
					this.darkMode = p.darkMode;
					localStorage.setItem("wubi_dark", this.darkMode ? "1" : "0");
					this.applyDarkClass();
				}
				if (typeof p.fontSize === "string" && ["sm", "md", "lg"].includes(p.fontSize)) {
					this.fontSize = p.fontSize;
					localStorage.setItem("wubi_font_size", this.fontSize);
				}
				if (p.inputMode === "ime" || p.inputMode === "builtin") {
					this.inputMode = p.inputMode;
					localStorage.setItem("wubi_input_mode", this.inputMode);
				}
				if (["top", "dock_top", "follow"].includes(p.inputDockMode)) {
					this.inputDockMode = p.inputDockMode;
					localStorage.setItem("wubi_input_dock", this.inputDockMode);
				}
				if (typeof p.showArticleKb === "boolean") {
					this.showArticleKb = p.showArticleKb;
					localStorage.setItem("wubi_show_article_kb", this.showArticleKb ? "1" : "0");
				}
			}
			return true;
		},

		touchLocalState(immediateSync = false) {
			this.stateUpdatedAt = Date.now();
			localStorage.setItem("wubi_state_updated_at_v1", String(this.stateUpdatedAt));
			this.scheduleCloudSync(immediateSync ? 150 : 2000);
		},

		scheduleCloudSync(delayMs = 2000) {
			if (this.syncTimerId) clearTimeout(this.syncTimerId);
			this.syncTimerId = setTimeout(() => {
				this.syncTimerId = null;
				this.pushCloudState();
			}, delayMs);
		},

		async pullCloudState() {
			if (typeof fetch !== "function") return;
			this.syncStatus = "syncing";
			this.lastCloudPullMs = Date.now();
			try {
				const prof = encodeURIComponent((this.syncProfileId || "default").trim() || "default");
				const resp = await fetch(`/api/state?profile=${prof}`, { cache: "no-store" });
				if (!resp.ok) {
					this.syncStatus = "offline";
					this.syncMessage = "当前为本地离线存储模式";
					return;
				}
				const json = await resp.json();
				if (json && json.data) {
					this.mergeSyncPayload(json.data);
					this.progress = Math.min(Number(this.progressMap[this.currentArticleId]) || 0, this.target.length);
					if (this.isArticleFinished() && (this.completedMap[this.currentArticleId]?.count || 0) > 0) {
						this.sessionCompletedRecorded = true;
					}
					this.scheduleMoveInputBox();
				}
				this.syncStatus = "synced";
				this.syncMessage = `已云同步 (${new Date().toLocaleTimeString()})`;
			} catch (_) {
				this.syncStatus = "offline";
				this.syncMessage = "当前为本地离线存储模式";
			}
		},

		async pushCloudState(allowConflictRetry = true) {
			if (typeof fetch !== "function") return;
			this.syncStatus = "syncing";
			try {
				const prof = encodeURIComponent((this.syncProfileId || "default").trim() || "default");
				const resp = await fetch(`/api/state?profile=${prof}`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(this.buildSyncPayload()),
				});
				if (!resp.ok) {
					this.syncStatus = "offline";
					this.syncMessage = "当前为本地离线存储模式";
					return;
				}
				const json = await resp.json();
				if (json && json.stale && json.data && allowConflictRetry) {
					this.mergeSyncPayload(json.data);
					this.stateUpdatedAt = Math.max(Date.now(), Number(json.serverUpdatedAt || 0) + 1);
					localStorage.setItem("wubi_state_updated_at_v1", String(this.stateUpdatedAt));
					await this.pushCloudState(false);
					return;
				}
				this.syncStatus = "synced";
				this.syncMessage = `已云同步 (${new Date().toLocaleTimeString()})`;
			} catch (_) {
				this.syncStatus = "offline";
				this.syncMessage = "当前为本地离线存储模式";
			}
		},

		changeSyncProfile() {
			const clean = (this.syncProfileId || "default").trim().replace(/[^a-zA-Z0-9_-]/g, "") || "default";
			this.syncProfileId = clean;
			localStorage.setItem("wubi_sync_profile_v1", clean);
			this.pullCloudState();
		},

		exportAllData() {
			const blob = new Blob([JSON.stringify(this.buildSyncPayload(), null, 2)], { type: "application/json" });
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = `86wubi-backup-${new Date().toISOString().slice(0, 10)}.json`;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			URL.revokeObjectURL(url);
			this.importExportMsg = "已导出 JSON 备份文件。";
		},

		importAllData(event) {
			const file = event?.target?.files?.[0];
			if (!file) return;
			const reader = new FileReader();
			reader.onload = () => {
				try {
					const parsed = JSON.parse(String(reader.result || ""));
					this.mergeSyncPayload(parsed);
					this.touchLocalState(true);
					this.loadArticle(this.currentArticleId);
					this.importExportMsg = "导入成功，进度与历史成绩已合并！";
				} catch (_) {
					this.importExportMsg = "导入失败：JSON 格式无效。";
				}
				if (event.target) event.target.value = "";
			};
			reader.readAsText(file, "utf-8");
		},

		// --- Radical Practice Mode (with SRS persistence) ---
		getKeyInfo(letter) {
			return keyMap[letter] || null;
		},

		changeRadicalScope(scope) {
			this.radicalScope = scope;
			localStorage.setItem("wubi_radical_scope", scope);
			this.rebuildRadicalPool();
		},

		buildPromptsForScope(scope) {
			if (scope === "mistakes") {
				return [...this.radicalMistakes];
			}
			const keys = data.keys || [];
			if (scope === "level1") {
				return keys.map(k => ({
					uid: `l1_${k.key}`,
					glyph: k.level1,
					label: "一级简码（高频单字）",
					key: k.key,
					pos: k.pos,
					zoneName: k.zoneName,
					keyName: k.keyName,
					mnemonic: k.mnemonic
				}));
			}
			const zoneFilter = scope.startsWith("zone") ? Number(scope.slice(4)) : null;
			const list = [];
			for (const k of keys) {
				if (zoneFilter && k.zone !== zoneFilter) continue;
				for (const r of k.radicals) {
					list.push({
						uid: `rad_${k.key}_${r.glyph}`,
						glyph: r.glyph,
						label: r.label,
						key: k.key,
						pos: k.pos,
						zoneName: k.zoneName,
						keyName: k.keyName,
						mnemonic: k.mnemonic
					});
				}
			}
			return list;
		},

		rebuildRadicalPool() {
			if (this.nextPromptTimer) {
				clearTimeout(this.nextPromptTimer);
				this.nextPromptTimer = null;
			}
			this.radicalPool = this.buildPromptsForScope(this.radicalScope);
			this.pickNextRadical(true);
		},

		getPromptWeight(p) {
			const stat = this.radicalItemStats[p.uid];
			if (!stat) return 1.4; // slightly favor unseen items
			const wrong = stat.wrong || 0;
			const correct = stat.correct || 0;
			return Math.max(0.35, 1 + wrong * 2.5 - Math.min(0.65, correct * 0.12));
		},

		pickNextRadical(clearStatus = false) {
			if (this.radicalPool.length === 0) {
				if (this.radicalScope === "mistakes") {
					this.radicalScope = "all";
					localStorage.setItem("wubi_radical_scope", "all");
					this.radicalPool = this.buildPromptsForScope("all");
				}
			}
			if (!this.radicalPool.length) {
				this.currentPrompt = null;
				return;
			}
			let candidates = this.radicalPool;
			if (candidates.length > 1 && this.currentPrompt) {
				candidates = candidates.filter(p => p.uid !== this.currentPrompt.uid);
			}
			const weights = candidates.map(p => this.getPromptWeight(p));
			const totalW = weights.reduce((a, b) => a + b, 0);
			let roll = Math.random() * totalW;
			let pick = candidates[candidates.length - 1];
			for (let i = 0; i < candidates.length; i++) {
				roll -= weights[i];
				if (roll <= 0) {
					pick = candidates[i];
					break;
				}
			}
			this.currentPrompt = pick;
			if (clearStatus) {
				this.radicalState = "";
				this.radicalMessage = "";
				this.highlightKey = "";
				this.wrongKey = "";
			}
		},

		onRadicalKeydown(e) {
			if (this.mode !== "radical" || !this.currentPrompt) return;
			const tag = (e.target && e.target.tagName) || "";
			if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
			if (e.ctrlKey || e.altKey || e.metaKey) return;

			if (e.isComposing || e.key === "Process" || e.keyCode === 229) {
				this.imeBlockedWarn = true;
				return;
			}
			this.imeBlockedWarn = false;

			if (e.key === " " || e.key === "Enter") {
				e.preventDefault();
				const p = this.currentPrompt;
				this.highlightKey = p.key;
				this.wrongKey = "";
				this.radicalState = "err";
				this.radicalMessage = `答案：${p.key.toUpperCase()}（${p.pos} ${p.zoneName}·${p.keyName}键）｜${p.mnemonic}`;
				return;
			}

			const letter = (e.key || "").toLowerCase();
			if (/^[a-y]$/.test(letter)) {
				e.preventDefault();
				this.submitRadicalGuess(letter);
			}
		},

		submitRadicalGuess(letter) {
			if (!this.currentPrompt || letter === "z") return;
			if (this.nextPromptTimer) return;

			const p = this.currentPrompt;
			this.radicalStats.total += 1;
			const itemStat = this.radicalItemStats[p.uid] || { correct: 0, wrong: 0 };

			if (letter === p.key) {
				this.radicalStats.correct += 1;
				this.radicalStats.streak += 1;
				if (this.radicalStats.streak > this.radicalStats.bestStreak) {
					this.radicalStats.bestStreak = this.radicalStats.streak;
				}
				itemStat.correct = (itemStat.correct || 0) + 1;
				this.radicalItemStats[p.uid] = itemStat;
				localStorage.setItem("wubi_radical_item_stats_v1", JSON.stringify(this.radicalItemStats));

				this.radicalState = "ok";
				this.highlightKey = p.key;
				this.wrongKey = "";
				this.radicalMessage = `正确！${p.key.toUpperCase()} 键（${p.keyName}）｜${p.mnemonic}`;

				if (this.radicalScope === "mistakes") {
					this.radicalMistakes = this.radicalMistakes.filter(m => m.uid !== p.uid);
					localStorage.setItem("wubi_radical_mistakes_v1", JSON.stringify(this.radicalMistakes));
					this.radicalPool = [...this.radicalMistakes];
				}
				this.touchLocalState();

				this.nextPromptTimer = setTimeout(() => {
					this.nextPromptTimer = null;
					this.pickNextRadical(true);
				}, 380);
			} else {
				this.radicalStats.streak = 0;
				itemStat.wrong = (itemStat.wrong || 0) + 1;
				this.radicalItemStats[p.uid] = itemStat;
				localStorage.setItem("wubi_radical_item_stats_v1", JSON.stringify(this.radicalItemStats));

				this.radicalState = "err";
				this.wrongKey = letter;
				this.highlightKey = p.key;
				this.radicalMessage = `按了 ${letter.toUpperCase()}，正确键位是 ${p.key.toUpperCase()}（${p.pos} ${p.zoneName}·${p.keyName}）｜${p.mnemonic}`;

				if (!this.radicalMistakes.some(m => m.uid === p.uid)) {
					this.radicalMistakes.push(p);
					localStorage.setItem("wubi_radical_mistakes_v1", JSON.stringify(this.radicalMistakes));
				}
				this.touchLocalState();
			}
		},

		getRadicalAccuracy() {
			if (!this.radicalStats.total) return "100%";
			return `${Math.round((this.radicalStats.correct / this.radicalStats.total) * 100)}%`;
		},

		resetRadicalStats() {
			this.radicalStats = { correct: 0, total: 0, streak: 0, bestStreak: 0 };
			this.radicalMistakes = [];
			this.radicalItemStats = {};
			localStorage.setItem("wubi_radical_mistakes_v1", "[]");
			localStorage.setItem("wubi_radical_item_stats_v1", "{}");
			this.touchLocalState(true);
			this.rebuildRadicalPool();
		},

		// --- Radical & Character Lookup Mode ---
		openLookupFor(query = "") {
			if (typeof query === "string" && query.trim()) {
				this.lookupQuery = query.trim();
			}
			this.focusMode = false;
			this.setMode("lookup");
			this.$nextTick(() => {
				if (this.$refs.lookupInput) this.$refs.lookupInput.focus();
			});
		},

		selectLookupKey(letter) {
			if (!keyMap[letter]) return;
			this.selectedLookupKey = letter;
		},

		getLookupKeySamples(letter, limit = 12) {
			if (!letter) return [];
			const out = [];
			const seen = new Set();
			for (const [ch, rank] of charRankMap.entries()) {
				const codes = this.getCharStandardCodes(ch);
				if (!codes.length) continue;
				const full = codes[codes.length - 1];
				if (full[0] === letter && !seen.has(ch)) {
					seen.add(ch);
					out.push({ ch, code: codes[0], full, rank });
				}
				if (out.length >= limit * 3) break;
			}
			out.sort((a, b) => a.code.length - b.code.length || a.rank - b.rank);
			return out.slice(0, limit);
		},

		getLookupResults() {
			const q = (this.lookupQuery || "").trim();
			if (!q) {
				return { hasQuery: false, matchedKeys: [], matchedChars: [], matchedPhrase: null, matchedByCode: [] };
			}
			const lower = q.toLowerCase();
			const keys = data.keys || [];

			// 1. Radical / key / zone / mnemonic match
			const matchedKeys = keys.filter(k => {
				if (k.key === lower || k.pos === q) return true;
				if (k.keyName === q || k.level1 === q) return true;
				if (k.zoneName.includes(q) || k.mnemonic.includes(q)) return true;
				if ((k.radicals || []).some(r => r.glyph.includes(q) || r.label.includes(q))) return true;
				const aliases = RADICAL_ALIASES[k.key] || [];
				return aliases.some(a => a === q || (q.length >= 2 && a.includes(q)) || (a.length >= 2 && q.includes(a)));
			});

			// 2. CJK character decomposition lookup
			const uniqueChars = [];
			const seenCh = new Set();
			for (const ch of Array.from(q)) {
				if (this.isCjk(ch) && !seenCh.has(ch)) {
					seenCh.add(ch);
					uniqueChars.push(ch);
					if (uniqueChars.length >= 16) break;
				}
			}

			const matchedChars = uniqueChars.map(ch => {
				const codes = this.getCharStandardCodes(ch);
				const full = codes.length ? codes[codes.length - 1] : "";
				const steps = Array.from(full).map((letter, idx) => {
					const ko = keyMap[letter];
					return {
						idx: idx + 1,
						key: letter,
						pos: ko?.pos || "",
						keyName: ko?.keyName || "",
						zoneName: ko?.zoneName || "",
						mnemonic: ko?.mnemonic || "",
					};
				});
				const peers = full
					? (this.charCollisionMap.get(full) || []).filter(p => p.text !== ch).slice(0, 5).map(p => p.text)
					: [];
				return {
					ch,
					codes,
					full,
					hasGif: this.hasCachedGif(ch),
					steps,
					peers,
				};
			});

			// 3. Phrase encoding lookup if query contains 2+ consecutive CJK chars
			let matchedPhrase = null;
			const cjkArr = Array.from(q).filter(c => this.isCjk(c));
			if (cjkArr.length >= 2) {
				const word = cjkArr.join("");
				const pCode = this.getPhraseCode(word);
				if (pCode) {
					const ruleDesc = cjkArr.length === 2
						? "二字词：第 1 字前两码 + 第 2 字前两码"
						: (cjkArr.length === 3
							? "三字词：第 1 字首码 + 第 2 字首码 + 第 3 字前两码"
							: "四字及以上：前 3 字首码 + 末字首码");
					matchedPhrase = { word, code: pCode, ruleDesc };
				}
			}

			// 4. Reverse lookup by Wubi code (a-z, supports z wildcard)
			let matchedByCode = [];
			if (/^[a-z]{1,4}$/.test(lower)) {
				if (lower.includes("z")) {
					const pattern = new RegExp(`^${lower.replace(/z/g, "[a-y]")}$`);
					for (const [code, entries] of this.directCodeMap.entries()) {
						if (!pattern.test(code)) continue;
						for (const item of entries) {
							if (!matchedByCode.some(m => m.text === item.text && m.code === code)) {
								matchedByCode.push({ text: item.text, code, isPhrase: item.isPhrase, rank: item.rank });
							}
						}
						if (matchedByCode.length >= 48) break;
					}
				} else {
					for (const item of this.directCodeMap.get(lower) || []) {
						matchedByCode.push({ text: item.text, code: lower, isPhrase: item.isPhrase, rank: item.rank });
					}
					if (matchedByCode.length < 24) {
						for (const [code, entries] of this.directCodeMap.entries()) {
							if (code === lower || !code.startsWith(lower)) continue;
							for (const item of entries) {
								if (!matchedByCode.some(m => m.text === item.text && m.code === code)) {
									matchedByCode.push({ text: item.text, code, isPhrase: item.isPhrase, rank: item.rank + code.length * 10 });
								}
							}
							if (matchedByCode.length >= 48) break;
						}
					}
				}
				matchedByCode.sort((a, b) => a.code.length - b.code.length || a.rank - b.rank);
				matchedByCode = matchedByCode.slice(0, 32);
			}

			return { hasQuery: true, matchedKeys, matchedChars, matchedPhrase, matchedByCode };
		},

		practiceZoneFromLookup(zoneNum) {
			this.changeRadicalScope(`zone${zoneNum}`);
			this.setMode("radical");
		},

		addLookupTokenToFocus(token) {
			if (!token) return;
			const prev = this.weakCharsMap[token] || { count: 0, lastAt: "" };
			this.weakCharsMap[token] = {
				count: (prev.count || 0) + 1,
				lastAt: new Date().toISOString(),
			};
			localStorage.setItem("wubi_weak_chars_v1", JSON.stringify(this.weakCharsMap));
			if (token.length >= 2 && !this.parseCustomWordList(this.fusionCustomWords).includes(token)) {
				this.fusionCustomWords = `${this.fusionCustomWords} ${token}`.trim();
				this.onCustomHfWordsChange();
			} else {
				this.touchLocalState(true);
			}
			this.lookupToast = `已将「${token}」加入生疏/重点强化清单`;
			if (this.lookupToastTimer) clearTimeout(this.lookupToastTimer);
			this.lookupToastTimer = setTimeout(() => {
				this.lookupToast = "";
				this.lookupToastTimer = null;
			}, 2500);
		},

		// --- Mnemonics & All Brief Codes Cheatsheet ---
		buildCheatsheetIndex() {
			const keys = data.keys || [];
			const orderMap = new Map();
			keys.forEach((k, idx) => orderMap.set(k.key, idx));

			const zonesMap = new Map();
			for (const k of keys) {
				if (!zonesMap.has(k.zone)) {
					zonesMap.set(k.zone, { zone: k.zone, zoneName: k.zoneName, keys: [] });
				}
				zonesMap.get(k.zone).keys.push(k);
			}
			this.csZoneGroups = Array.from(zonesMap.values());

			this.csLevel1 = keys.map(k => ({
				key: k.key,
				code: k.key,
				pos: k.pos,
				zone: k.zone,
				zoneName: k.zoneName,
				keyName: k.keyName,
				ch: k.level1,
				fullCode: this.getCharFullCode(k.level1),
			}));

			const level2List = [];
			const level2ByKey = {};
			const cellMap = new Map();
			for (const k of keys) level2ByKey[k.key] = [];

			const level3List = [];
			const level3ByKey = {};
			const keyCounts = {};
			for (const k of keys) {
				level3ByKey[k.key] = [];
				keyCounts[k.key] = { total: 0, strict: 0 };
			}

			for (const [ch, rawCodes] of Object.entries(data.charCodes || {})) {
				const codes = (rawCodes || []).filter(c => /^[a-y]{1,4}$/.test(c));
				if (!codes.length) continue;
				const fullCode = codes[codes.length - 1];
				const shortest = codes[0];
				const rank = charRankMap.get(ch) ?? 999999;
				const has4 = codes.some(c => c.length === 4);

				for (const c of codes) {
					const fk = c[0];
					const zone = keyMap[fk]?.zone || 1;
					if (c.length === 2 && level2ByKey[fk]) {
						const item = {
							ch,
							code: c,
							firstKey: fk,
							secondKey: c[1],
							zone,
							fullCode,
							rank,
						};
						level2List.push(item);
						level2ByKey[fk].push(item);
						if (!cellMap.has(c)) cellMap.set(c, item);
					} else if (c.length === 3 && level3ByKey[fk]) {
						const shortCode = shortest.length < 3 ? shortest : "";
						const item = {
							ch,
							code: c,
							firstKey: fk,
							zone,
							fullCode,
							has4,
							shortCode,
							rank,
						};
						level3List.push(item);
						level3ByKey[fk].push(item);
						keyCounts[fk].total += 1;
						if (has4) keyCounts[fk].strict += 1;
					}
				}
			}

			const sortKeyChar = (a, b) => {
				const la = Array.from(a);
				const lb = Array.from(b);
				const len = Math.min(la.length, lb.length);
				for (let i = 0; i < len; i++) {
					const oa = orderMap.get(la[i]) ?? 99;
					const ob = orderMap.get(lb[i]) ?? 99;
					if (oa !== ob) return oa - ob;
				}
				return a.localeCompare(b);
			};

			for (const k of keys) {
				level2ByKey[k.key].sort((a, b) => (orderMap.get(a.secondKey) ?? 99) - (orderMap.get(b.secondKey) ?? 99));
			}
			level2List.sort((a, b) => sortKeyChar(a.code, b.code));

			const sortL3 = (a, b) => {
				const cDiff = a.code.localeCompare(b.code);
				if (cDiff !== 0) return cDiff;
				if (a.has4 !== b.has4) return a.has4 ? -1 : 1;
				return a.rank - b.rank;
			};
			for (const k of keys) {
				level3ByKey[k.key].sort(sortL3);
			}
			level3List.sort(sortL3);

			this.csLevel2All = level2List;
			this.csLevel2ByKey = level2ByKey;
			this.csLevel2CellMap = cellMap;
			this.csLevel3All = level3List;
			this.csLevel3ByKey = level3ByKey;
			this.csLevel3KeyCounts = keyCounts;
		},

		setCheatsheetSection(sec) {
			this.cheatsheetSection = sec || "all";
			if (sec === "l3") this.cheatsheetL3Limit = 240;
		},

		setCheatsheetZone(z) {
			this.cheatsheetZone = z === "all" ? "all" : Number(z);
			if (this.cheatsheetZone !== "all" && this.cheatsheetL3Key !== "all") {
				const curZone = keyMap[this.cheatsheetL3Key]?.zone;
				if (curZone !== this.cheatsheetZone) {
					const firstInZone = (data.keys || []).find(k => k.zone === this.cheatsheetZone);
					if (firstInZone) this.cheatsheetL3Key = firstInZone.key;
				}
			}
		},

		getCheatsheetZoneGroups() {
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			return this.csZoneGroups
				.filter(g => this.cheatsheetZone === "all" || g.zone === Number(this.cheatsheetZone))
				.map(g => {
					const filteredKeys = !q ? g.keys : g.keys.filter(k =>
						k.key === q ||
						k.pos.includes(q) ||
						k.keyName.includes(q) ||
						k.level1.includes(q) ||
						k.mnemonic.toLowerCase().includes(q) ||
						k.zoneName.toLowerCase().includes(q) ||
						(k.radicals || []).some(r => r.glyph.includes(q) || r.label.toLowerCase().includes(q))
					);
					return { ...g, keys: filteredKeys };
				})
				.filter(g => g.keys.length > 0);
		},

		getCheatsheetLevel1() {
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			return this.csLevel1.filter(item => {
				if (this.cheatsheetZone !== "all" && item.zone !== Number(this.cheatsheetZone)) return false;
				if (!q) return true;
				return item.ch.includes(q) || item.key === q || item.pos.includes(q) || item.keyName.includes(q) || item.fullCode.includes(q);
			});
		},

		getCheatsheetLevel2Groups() {
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			const out = [];
			for (const k of data.keys || []) {
				if (this.cheatsheetZone !== "all" && k.zone !== Number(this.cheatsheetZone)) continue;
				const items = (this.csLevel2ByKey[k.key] || []).filter(it => {
					if (!q) return true;
					return it.ch.includes(q) || it.code.includes(q) || it.fullCode.includes(q);
				});
				if (items.length > 0) {
					out.push({ keyInfo: k, items });
				}
			}
			return out;
		},

		getCheatsheetMatrixKeys() {
			return data.keys || [];
		},

		getCheatsheetMatrixCell(rKey, cKey) {
			return this.csLevel2CellMap.get(`${rKey}${cKey}`) || null;
		},

		isCheatsheetCellDimmed(cell, rKey) {
			if (!cell) return false;
			if (this.cheatsheetZone !== "all" && keyMap[rKey]?.zone !== Number(this.cheatsheetZone)) return true;
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			if (!q) return false;
			return !(cell.ch.includes(q) || cell.code.includes(q) || cell.fullCode.includes(q));
		},

		getCheatsheetLevel3Stats() {
			let total = 0;
			for (const k of data.keys || []) {
				if (this.cheatsheetZone !== "all" && k.zone !== Number(this.cheatsheetZone)) continue;
				const c = this.csLevel3KeyCounts[k.key];
				if (c) total += this.cheatsheetL3Strict ? c.strict : c.total;
			}
			return total;
		},

		getCheatsheetLevel3KeyList() {
			return (data.keys || [])
				.filter(k => this.cheatsheetZone === "all" || k.zone === Number(this.cheatsheetZone))
				.map(k => ({
					key: k.key,
					zone: k.zone,
					count: this.cheatsheetL3Strict
						? (this.csLevel3KeyCounts[k.key]?.strict || 0)
						: (this.csLevel3KeyCounts[k.key]?.total || 0),
				}));
		},

		getCheatsheetLevel3View() {
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			let pool;
			if (q) {
				pool = this.csLevel3All.filter(it => {
					if (this.cheatsheetZone !== "all" && it.zone !== Number(this.cheatsheetZone)) return false;
					if (this.cheatsheetL3Strict && !it.has4) return false;
					return it.ch.includes(q) || it.code.includes(q) || it.fullCode.includes(q);
				});
				const limit = this.cheatsheetL3Limit;
				return { items: pool.slice(0, limit), total: pool.length, hasMore: pool.length > limit };
			}
			if (this.cheatsheetL3Key !== "all") {
				const raw = this.csLevel3ByKey[this.cheatsheetL3Key] || [];
				pool = this.cheatsheetL3Strict ? raw.filter(it => it.has4) : raw;
				return { items: pool, total: pool.length, hasMore: false };
			}
			pool = this.csLevel3All.filter(it => {
				if (this.cheatsheetZone !== "all" && it.zone !== Number(this.cheatsheetZone)) return false;
				if (this.cheatsheetL3Strict && !it.has4) return false;
				return true;
			});
			const limit = this.cheatsheetL3Limit;
			return { items: pool.slice(0, limit), total: pool.length, hasMore: pool.length > limit };
		},

		practiceLevel1FromCheatsheet() {
			this.changeRadicalScope("level1");
			this.setMode("radical");
		},

		generateBriefDrill(level = 2) {
			let chars = [];
			let label = "";
			if (level === 1) {
				chars = this.getCheatsheetLevel1().map(i => i.ch);
				if (!chars.length) chars = this.csLevel1.map(i => i.ch);
				label = this.cheatsheetZone === "all" ? "一级简码 25 字" : `第${this.cheatsheetZone}区一级简码`;
			} else {
				const groups = this.getCheatsheetLevel2Groups();
				const allFiltered = groups.flatMap(g => g.items);
				const ranked = [...allFiltered].sort((a, b) => a.rank - b.rank).slice(0, 120);
				chars = ranked.map(i => i.ch);
				label = this.cheatsheetZone === "all"
					? `高频二级简码（前 ${chars.length} 字）`
					: `第${this.cheatsheetZone}区全部二级简码（${chars.length} 字）`;
			}
			if (!chars.length) return;

			const lines = [];
			const orderedLine = [];
			for (let i = 0; i < chars.length; i += 5) {
				orderedLine.push(chars.slice(i, i + 5).join(""));
			}
			lines.push(orderedLine.join("，") + "。");

			const targetChars = level === 1 ? 150 : Math.min(260, Math.max(120, chars.length * 2));
			const randPool = [];
			while (randPool.length < targetChars) {
				const shuffled = [...chars].sort(() => Math.random() - 0.5);
				randPool.push(...shuffled);
			}
			const trimmed = randPool.slice(0, targetChars);
			const drillSentences = [];
			for (let i = 0; i < trimmed.length; i += 5) {
				const seg = trimmed.slice(i, i + 5).join("");
				drillSentences.push(seg + ((i / 5) % 4 === 3 ? "。" : "，"));
			}
			const bodyText = `简码强化 · ${label}\n\n${lines.join("\n")}\n\n${drillSentences.join("").replace(/，$/, "。")}`;
			const id = level === 1 ? "custom_brief_l1" : "custom_brief_l2";
			const title = `简码特训 · ${label}`;
			const existingIdx = this.customArticles.findIndex(a => a.id === id);
			const articleObj = { id, title, category: "简码特训", text: bodyText };
			if (existingIdx >= 0) {
				this.customArticles.splice(existingIdx, 1, articleObj);
			} else {
				this.customArticles.push(articleObj);
			}
			this.progressMap[id] = 0;
			localStorage.setItem("wubi_custom_articles_v1", JSON.stringify(this.customArticles));
			localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
			this.touchLocalState(true);
			this.setMode("article");
			this.loadArticle(id);
		}
	};
}
