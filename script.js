function WubiApp() {
	const data = window.WUBI_DATA || { articles: [], keys: [], cachedChars: "", charCodes: {} };
	const cachedSet = new Set(data.cachedChars || "");
	const keyMap = Object.fromEntries((data.keys || []).map(k => [k.key, k]));

	const whitespaceSet = new Set([
		" ", "\b", "\t", "\n", "\v", "\f", "\r", "\"", "'", "\\",
		"\u0008", "\u0009", "\u000A", "\u000B", "\u000C", "\u000D",
		"\u0020", "\u0022", "\u0027", "\u005C", "\u00A0", "\u2028", "\u2029", "\uFEFF"
	]);
	const stopChars = "'\"()[]{}<>.,:;!?*&^%$#@~`-_=+/\\|abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789，。、“”《》——！？：、‘’；（）【】";
	const punctSet = new Set("'\"()[]{}<>.,:;!?*&^%$#@~`-_=+/\\|，。、“”《》——！？：、‘’；（）【】·…—");

	const QWERTY_ROWS = [
		["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
		["a", "s", "d", "f", "g", "h", "j", "k", "l"],
		["z", "x", "c", "v", "b", "n", "m"]
	];

	function safeReadJson(key, fallback) {
		try {
			const raw = localStorage.getItem(key);
			return raw ? JSON.parse(raw) : fallback;
		} catch (_) {
			return fallback;
		}
	}

	return {
		mode: localStorage.getItem("wubi_mode") || "article",
		darkMode: localStorage.getItem("wubi_dark") === "1",
		fontSize: localStorage.getItem("wubi_font_size") || "md",

		// Article mode state
		builtinArticles: data.articles || [],
		customArticles: safeReadJson("wubi_custom_articles_v1", []),
		progressMap: safeReadJson("wubi_progress_v1", {}),
		completedMap: safeReadJson("wubi_completed_v1", {}),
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

		// Typing speed stats for article mode
		sessionStartMs: 0,
		sessionEndMs: 0,
		sessionTyped: 0,
		sessionPhrasesTyped: 0,
		sessionCompletedRecorded: false,
		wpm: 0,
		moveTimerId: null,

		// Radical practice state
		radicalScope: localStorage.getItem("wubi_radical_scope") || "all",
		showRadicalHint: localStorage.getItem("wubi_radical_hint") !== "0",
		showKeyboardMap: localStorage.getItem("wubi_show_kb") !== "0",
		radicalPool: [],
		radicalMistakes: [],
		currentPrompt: null,
		radicalState: "", // '', 'ok', 'err'
		radicalMessage: "",
		highlightKey: "",
		wrongKey: "",
		imeBlockedWarn: false,
		radicalStats: { correct: 0, total: 0, streak: 0, bestStreak: 0 },
		nextPromptTimer: null,

		qwertyRows: QWERTY_ROWS,

		init() {
			this.applyDarkClass();
			// Migrate old single-article localStorage if present cleanly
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
			this.loadArticle(this.currentArticleId);
			this.rebuildRadicalPool();

			window.addEventListener("resize", () => {
				if (this.mode === "article") {
					this.triggerMoveInputBox();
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
		},

		setMode(nextMode) {
			this.mode = nextMode;
			localStorage.setItem("wubi_mode", nextMode);
			this.imeBlockedWarn = false;
			if (nextMode === "article") {
				this.$nextTick(() => this.triggerMoveInputBox());
			}
		},

		setFontSize(sz) {
			this.fontSize = sz;
			localStorage.setItem("wubi_font_size", sz);
			this.$nextTick(() => this.triggerMoveInputBox());
		},

		togglePref(prop, storageKey) {
			this[prop] = !this[prop];
			localStorage.setItem(storageKey, this[prop] ? "1" : "0");
			if (prop === "skipPunct" && this.skipPunct) {
				this.advanceSkippable();
			}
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
			const end = this.sessionEndMs || Date.now();
			return Math.max(1, Math.round((end - this.sessionStartMs) / 1000));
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

		markArticleCompleted() {
			if (!this.target.length || this.sessionCompletedRecorded) return;
			if (!this.sessionEndMs && this.sessionStartMs) {
				this.sessionEndMs = Date.now();
			}
			this.progress = this.target.length;
			this.saveProgress();
			this.sessionCompletedRecorded = true;
			const prev = this.completedMap[this.currentArticleId] || { count: 0, bestWpm: 0 };
			const dur = this.getSessionDurationSec();
			this.completedMap[this.currentArticleId] = {
				count: (prev.count || 0) + 1,
				lastWpm: this.wpm || prev.lastWpm || 0,
				bestWpm: Math.max(prev.bestWpm || 0, this.wpm || 0),
				lastDurationSec: dur,
				lastAt: new Date().toISOString(),
			};
			localStorage.setItem("wubi_completed_v1", JSON.stringify(this.completedMap));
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
			this.currentArticleId = art.id;
			localStorage.setItem("wubi_selected_article", art.id);
			this.target = art.text;
			this.progress = Math.min(Number(this.progressMap[art.id]) || 0, this.target.length);
			this.inputtext = "";
			this.sessionStartMs = 0;
			this.sessionEndMs = 0;
			this.sessionTyped = 0;
			this.sessionPhrasesTyped = 0;
			this.sessionCompletedRecorded = false;
			this.wpm = 0;
			this.showEditor = false;
			this.showFusionPanel = false;
			this.analyzeTargetPhrases();
			this.advanceSkippable();
			this.$nextTick(() => {
				this.moveInputBox();
				this.focusArticleInput();
			});
		},

		saveProgress() {
			this.progressMap[this.currentArticleId] = this.progress;
			localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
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

		getSegments(isDone) {
			const p = this.progress;
			const rangeStart = isDone ? 0 : p;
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
			if (list.length === 1) {
				return `编码 ${list[0]} · 首键 ${zoneTxt}`;
			}
			return `简码 ${list[0]} / 全码 ${list[list.length - 1]} · 首键 ${zoneTxt}`;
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

		focusArticleInput() {
			if (this.mode !== "article" || this.showEditor) return;
			const el = document.getElementById("inputtext");
			if (el) el.focus();
		},

		moveInputBox() {
			const stage = document.getElementById("article-stage");
			const cursor = document.getElementById("cursor");
			const box = document.getElementById("inputbox");
			if (!stage || !cursor || !box) return 0;

			const stageRect = stage.getBoundingClientRect();
			const cursorRect = cursor.getBoundingClientRect();
			if (cursorRect.bottom > window.innerHeight - 140 || cursorRect.top < 60) {
				cursor.scrollIntoView({ block: "center", behavior: "auto" });
			}
			const updatedStageRect = stage.getBoundingClientRect();
			const updatedCursorRect = cursor.getBoundingClientRect();
			const rawLeft = updatedCursorRect.left - updatedStageRect.left;
			const rawTop = updatedCursorRect.bottom - updatedStageRect.top + 6;
			const maxLeft = Math.max(8, stage.clientWidth - Math.max(box.offsetWidth, 190) - 8);
			const clampedLeft = Math.max(8, Math.min(rawLeft, maxLeft));

			box.style.left = `${Math.round(clampedLeft)}px`;
			box.style.top = `${Math.round(rawTop)}px`;
			return Math.round(clampedLeft) * 10007 + Math.round(rawTop);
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

		onTextChanged() {
			if (this.progress >= this.target.length) {
				this.inputtext = "";
				return;
			}
			let unmatched = "";
			let matchedNow = 0;
			for (let i = 0; i < this.inputtext.length; i++) {
				const ch = this.inputtext[i];
				if (this.progress < this.target.length && this.target[this.progress] === ch) {
					this.progress += 1;
					matchedNow += 1;
					this.advanceSkippable();
				} else {
					unmatched += ch;
				}
			}

			if (matchedNow > 0) {
				const now = Date.now();
				if (!this.sessionStartMs) {
					this.sessionStartMs = now;
				}
				this.sessionTyped += matchedNow;
				if (matchedNow >= 2) {
					this.sessionPhrasesTyped += 1;
				}
				const elapsedMin = Math.max((now - this.sessionStartMs) / 60000, 0.05);
				if (this.sessionTyped >= 2) {
					this.wpm = Math.round(this.sessionTyped / elapsedMin);
				}
				if (this.isArticleFinished() && !this.sessionEndMs) {
					this.sessionEndMs = now;
				}
			}

			this.inputtext = unmatched;
			this.saveProgress();
			this.$nextTick(() => this.moveInputBox());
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
			this.advanceSkippable();
			this.$nextTick(() => this.moveInputBox());
		},

		resetProgress() {
			this.progress = 0;
			this.inputtext = "";
			this.sessionStartMs = 0;
			this.sessionEndMs = 0;
			this.sessionTyped = 0;
			this.sessionPhrasesTyped = 0;
			this.sessionCompletedRecorded = false;
			this.wpm = 0;
			this.advanceSkippable();
			this.$nextTick(() => {
				this.moveInputBox();
				this.focusArticleInput();
			});
		},

		togglePhraseList() {
			this.showPhraseList = !this.showPhraseList;
			this.$nextTick(() => this.triggerMoveInputBox());
		},

		toggleFusionPanel() {
			this.showFusionPanel = !this.showFusionPanel;
			if (this.showFusionPanel) {
				this.showEditor = false;
				this.fusionError = "";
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
			this.analyzeTargetPhrases();
			this.$nextTick(() => this.moveInputBox());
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
			this.saveProgress();
			this.$nextTick(() => {
				this.moveInputBox();
				this.focusArticleInput();
			});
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

		buildWeavingSentence(batch, idx) {
			const [w1, w2, w3] = batch;
			if (batch.length >= 3) {
				const frames = [
					`在日常练习与实际应用中，我们要先理解「${w1}」的含义，再结合「${w2}」和「${w3}」反复巩固词组连打节奏。`,
					`当需要快速处理「${w1}」相关内容时，把「${w2}」与「${w3}」连成整词输入，能够有效减少敲击按键的次数。`,
					`今天重点围绕「${w1}」、「${w2}」和「${w3}」开展文章融合训练，做到眼中有词、手下出码、流畅自然。`,
				];
				return frames[idx % frames.length];
			}
			if (batch.length === 2) {
				const frames = [
					`只要把「${w1}」与「${w2}」的五笔词组编码记牢，遇到这类高频搭配就能直接四码上屏。`,
					`在实际写作与工作场景中，「${w1}」和「${w2}」出现频率很高，值得专门放在段落里多加巩固。`,
				];
				return frames[idx % frames.length];
			}
			return `针对重点高频词「${w1}」，建议结合上下文整词连打，强化手型记忆与输入连贯性。`;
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

			// Ensure all custom words appear in the generated article using natural weaving sentences
			const uncoveredCustom = customList.filter(w => !chosen.some(s => s.includes(w)));
			for (let i = 0; i < uncoveredCustom.length; i += 3) {
				chosen.push(this.buildWeavingSentence(uncoveredCustom.slice(i, i + 3), i));
			}

			// Fallback if neither sentences nor custom words produced enough text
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
			this.loadArticle(this.builtinArticles[0].id);
		},

		// --- Radical Practice Mode ---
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
			const pick = candidates[Math.floor(Math.random() * candidates.length)];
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
			if (letter === p.key) {
				this.radicalStats.correct += 1;
				this.radicalStats.streak += 1;
				if (this.radicalStats.streak > this.radicalStats.bestStreak) {
					this.radicalStats.bestStreak = this.radicalStats.streak;
				}
				this.radicalState = "ok";
				this.highlightKey = p.key;
				this.wrongKey = "";
				this.radicalMessage = `正确！${p.key.toUpperCase()} 键（${p.keyName}）｜${p.mnemonic}`;

				if (this.radicalScope === "mistakes") {
					this.radicalMistakes = this.radicalMistakes.filter(m => m.uid !== p.uid);
					this.radicalPool = [...this.radicalMistakes];
				}

				this.nextPromptTimer = setTimeout(() => {
					this.nextPromptTimer = null;
					this.pickNextRadical(true);
				}, 380);
			} else {
				this.radicalStats.streak = 0;
				this.radicalState = "err";
				this.wrongKey = letter;
				this.highlightKey = p.key;
				this.radicalMessage = `按了 ${letter.toUpperCase()}，正确键位是 ${p.key.toUpperCase()}（${p.pos} ${p.zoneName}·${p.keyName}）｜${p.mnemonic}`;

				if (!this.radicalMistakes.some(m => m.uid === p.uid)) {
					this.radicalMistakes.push(p);
				}
			}
		},

		getRadicalAccuracy() {
			if (!this.radicalStats.total) return "100%";
			return `${Math.round((this.radicalStats.correct / this.radicalStats.total) * 100)}%`;
		},

		resetRadicalStats() {
			this.radicalStats = { correct: 0, total: 0, streak: 0, bestStreak: 0 };
			this.radicalMistakes = [];
			this.rebuildRadicalPool();
		}
	};
}
