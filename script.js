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
		currentArticleId: localStorage.getItem("wubi_selected_article") || (data.articles[0]?.id || "bingdeng"),
		target: "",
		progress: 0,
		inputtext: "",
		isComposing: false,
		showDecompImg: localStorage.getItem("wubi_show_img") !== "0",
		showCodeHint: localStorage.getItem("wubi_show_code") !== "0",
		skipPunct: localStorage.getItem("wubi_skip_punct") === "1",

		// Custom article / editor drawer
		showEditor: false,
		editorTitle: "",
		editorContent: "",
		editorIsNew: false,

		// Typing speed stats for article mode
		sessionStartMs: 0,
		sessionTyped: 0,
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

		loadArticle(id) {
			const art = this.getAllArticles().find(a => a.id === id) || this.builtinArticles[0];
			if (!art) return;
			this.currentArticleId = art.id;
			localStorage.setItem("wubi_selected_article", art.id);
			this.target = art.text;
			this.progress = Math.min(Number(this.progressMap[art.id]) || 0, this.target.length);
			this.inputtext = "";
			this.sessionStartMs = 0;
			this.sessionTyped = 0;
			this.wpm = 0;
			this.showEditor = false;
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

		formatCharCodeHint(ch) {
			if (!ch) return "";
			const list = this.getCharCodes(ch);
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
				const elapsedMin = Math.max((now - this.sessionStartMs) / 60000, 0.05);
				if (this.sessionTyped >= 2) {
					this.wpm = Math.round(this.sessionTyped / elapsedMin);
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
			this.advanceSkippable();
			this.$nextTick(() => this.moveInputBox());
		},

		resetProgress() {
			this.progress = 0;
			this.inputtext = "";
			this.sessionStartMs = 0;
			this.sessionTyped = 0;
			this.wpm = 0;
			this.advanceSkippable();
			this.$nextTick(() => {
				this.moveInputBox();
				this.focusArticleInput();
			});
		},

		openEditor(asNew) {
			if (this.showEditor && this.editorIsNew === asNew) {
				this.showEditor = false;
				this.$nextTick(() => this.triggerMoveInputBox());
				return;
			}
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
			if (!cleanText) return;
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
			localStorage.setItem("wubi_custom_articles_v1", JSON.stringify(this.customArticles));
			localStorage.setItem("wubi_progress_v1", JSON.stringify(this.progressMap));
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
			this.pickNextRadical(true);
		}
	};
}
