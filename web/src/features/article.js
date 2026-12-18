/** Article typing stage, builtin direct engine integration, cursor tracking, custom editor & fusion drawers. */

import {
	HESITATE_MAX_MS,
	HESITATE_MIN_MS,
	IDLE_PAUSE_MS,
	STORAGE_KEYS,
} from "../constants.js";
import {
	formatCharCodeHint,
	getCharCodes,
	getCharFullCode,
	getCharStandardCodes,
	getPhraseCode,
	queryDirectCandidates,
} from "../engine/codec.js";
import { mapDirectPunctuation } from "../engine/direct-input.js";
import { buildFusionArticleContent } from "../engine/fusion.js";
import {
	analyzeTextPhrases,
	buildArticleSegments,
	buildHfIndex,
} from "../engine/phrase-analyzer.js";
import { writeBool, writeJson, writeStr } from "../store/storage.js";
import { formatDuration } from "../utils/shuffle.js";
import { isCjk, isPunct, isSpaceChar, isStopWord, parseCustomWordList } from "../utils/text.js";

export function createArticleMethods(data, keyMap, cachedSet) {
	let segCacheDoneKey = "";
	let segCacheDoneVal = [];
	let segCacheTodoKey = "";
	let segCacheTodoVal = [];
	let candCacheKey = "";
	let candCacheVal = [];
	let moveRafId = 0;

	return {
		isSpaceChar,
		isStopWord,
		isCjk,
		formatDuration,
		parseCustomWordList,

		hasCachedGif(ch) {
			return Boolean(ch && cachedSet.has(ch));
		},

		getCharGifSrc(ch) {
			return `assets/gif/${encodeURIComponent(ch)}.gif`;
		},

		getCharCodes(ch) {
			return getCharCodes(data.charCodes, ch);
		},

		getCharStandardCodes(ch) {
			return getCharStandardCodes(data.charCodes, ch);
		},

		getCharFullCode(ch) {
			return getCharFullCode(data.charCodes, ch);
		},

		getPhraseCode(word) {
			return getPhraseCode(data.charCodes, word);
		},

		formatCharCodeHint(ch) {
			return formatCharCodeHint(data.charCodes, keyMap, this.charCollisionMap, ch, this.codesLoaded);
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

		getPhraseHitRatio() {
			const possible = this.articlePhraseStats?.phraseCharCount || 0;
			if (!possible || !this.sessionPhraseChars) return "--";
			return `${Math.min(100, Math.round((this.sessionPhraseChars / possible) * 100))}%`;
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
					this.activeAccumMs += 400;
				}
			}
			this.lastActiveTickMs = now;
			this.isTypingPaused = false;
		},

		resetSessionMetrics() {
			this.stopIdleTicker();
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
			this.wpm = 0;
			this.sessionCompletedRecorded =
				this.target.length > 0 &&
				this.progress >= this.target.length &&
				(this.completedMap[this.currentArticleId]?.count || 0) > 0;
		},

		markArticleCompleted() {
			if (!this.target.length || this.sessionCompletedRecorded) return;
			if (!this.sessionEndMs && this.sessionStartMs) {
				this.sessionEndMs = Date.now();
			}
			this.stopIdleTicker();
			this.progress = this.target.length;
			this.progressMap[this.currentArticleId] = this.progress;
			writeJson(STORAGE_KEYS.progress, this.progressMap);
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
			writeJson(STORAGE_KEYS.completed, this.completedMap);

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
			writeJson(STORAGE_KEYS.history, this.practiceHistory);
			this.touchLocalState(true);
		},

		goToNextArticle() {
			if (this.isArticleFinished() && !this.sessionCompletedRecorded) {
				this.markArticleCompleted();
			}
			const next = this.getNextArticle();
			if (next) this.loadArticle(next.id);
		},

		loadArticle(id) {
			const art = this.getAllArticles().find(a => a.id === id) || this.builtinArticles[0];
			if (!art) return;
			this.currentArticleId = art.id;
			writeStr(STORAGE_KEYS.selectedArticle, art.id);
			this.target = art.text;
			this.progress = Math.min(Number(this.progressMap[art.id]) || 0, this.target.length);
			this.resetSessionMetrics();
			this.showEditor = false;
			this.showFusionPanel = false;
			this.analyzeTargetPhrases();
			this.advanceSkippable(false);
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		saveProgress() {
			this.progressMap[this.currentArticleId] = this.progress;
			writeJson(STORAGE_KEYS.progress, this.progressMap);
			this.touchLocalState();
		},

		rebuildHfIndex() {
			const res = buildHfIndex(this.highFreqGroups, this.fusionCustomWords);
			this.hfWordSet = res.hfWordSet;
			this.hfGroupMap = res.hfGroupMap;
			this.hfMaxLen = res.hfMaxLen;
		},

		analyzeTargetPhrases() {
			const res = analyzeTextPhrases(this.target, this.hfWordSet, this.hfGroupMap, this.hfMaxLen, data.charCodes);
			this.articleTokens = res.articleTokens;
			this.charPhraseMap = res.charPhraseMap;
			this.articlePhraseStats = res.articlePhraseStats;
			this.articleVersion += 1;
		},

		getDirectCandidates() {
			const key = `${this.directBuffer}|${this.codesRevision}|${this.directCodeMap?.size || 0}`;
			if (candCacheKey === key) return candCacheVal;
			candCacheKey = key;
			candCacheVal = queryDirectCandidates(this.directCodeMap, this.directBuffer);
			return candCacheVal;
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
			if (!isCjk(ch)) return { keys: [], stepIdx: -1, label: "" };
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
			const key = `${this.articleVersion}|${this.progress}|${this.highlightPhrases}|${this.codesRevision}`;
			if (isDone) {
				if (segCacheDoneKey === key) return segCacheDoneVal;
				segCacheDoneKey = key;
				segCacheDoneVal = buildArticleSegments(
					this.articleTokens,
					this.charPhraseMap,
					this.progress,
					this.target.length,
					this.highlightPhrases,
					true
				);
				return segCacheDoneVal;
			}
			if (segCacheTodoKey === key) return segCacheTodoVal;
			segCacheTodoKey = key;
			segCacheTodoVal = buildArticleSegments(
				this.articleTokens,
				this.charPhraseMap,
				this.progress,
				this.target.length,
				this.highlightPhrases,
				false
			);
			return segCacheTodoVal;
		},

		getCurrentChar() {
			return this.target[this.progress] || "";
		},

		getProgressPercent() {
			if (!this.target.length) return 100;
			return Math.min(100, Math.round((this.progress / this.target.length) * 100));
		},

		advanceSkippable(persistIfMoved = true) {
			const startProg = this.progress;
			while (this.progress < this.target.length) {
				const ch = this.target[this.progress];
				if (isSpaceChar(ch) || (this.skipPunct && isPunct(ch))) {
					this.progress += 1;
				} else {
					break;
				}
			}
			if (persistIfMoved && this.progress !== startProg) {
				this.saveProgress();
			}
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
			const minTop = dockRect ? dockRect.bottom + 4 : (boxRect ? boxRect.bottom + 4 : 40);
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
					if (moveRafId) cancelAnimationFrame(moveRafId);
					moveRafId = requestAnimationFrame(() => {
						moveRafId = 0;
						this.moveInputBox();
					});
				}
			});
		},

		triggerMoveInputBox() {
			this.scheduleMoveInputBox();
		},

		recordWeakTarget(pos, reason = "error") {
			const ch = this.target[pos];
			if (!isCjk(ch)) return;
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
			if (this.weakDismissedMap && this.weakDismissedMap[token]) {
				delete this.weakDismissedMap[token];
			}
			writeJson(STORAGE_KEYS.weakChars, this.weakCharsMap);
			this.touchLocalState();
		},

		decayWeakTarget(pos) {
			const ch = this.target[pos];
			if (!isCjk(ch)) return;
			const phrase = this.charPhraseMap[pos];
			const token = phrase && phrase.text ? phrase.text : ch;
			let changed = false;
			for (const candidate of [token, ch]) {
				const rec = this.weakCharsMap[candidate];
				if (rec && rec.count > 0) {
					const nextCount = rec.count - 1;
					if (nextCount <= 0) {
						delete this.weakCharsMap[candidate];
						this.weakDismissedMap[candidate] = Date.now();
					} else {
						this.weakCharsMap[candidate] = { ...rec, count: nextCount };
					}
					changed = true;
				}
			}
			if (changed) {
				writeJson(STORAGE_KEYS.weakChars, this.weakCharsMap);
				this.touchLocalState();
			}
		},

		dismissWeakToken(token) {
			if (!token || !this.weakCharsMap[token]) return;
			delete this.weakCharsMap[token];
			this.weakDismissedMap[token] = Date.now();
			this.sessionWeakList = this.sessionWeakList.filter(t => t !== token);
			writeJson(STORAGE_KEYS.weakChars, this.weakCharsMap);
			this.touchLocalState(true);
		},

		clearWeakChars() {
			const now = Date.now();
			for (const tok of Object.keys(this.weakCharsMap || {})) {
				this.weakDismissedMap[tok] = now;
			}
			this.weakCharsMap = {};
			this.sessionWeakList = [];
			writeJson(STORAGE_KEYS.weakChars, {});
			this.touchLocalState(true);
		},

		applyTypedText(str) {
			if (this.isArticleFinished()) return "";
			const now = Date.now();
			const waitMs = this.lastCharEnterMs > 0 ? (now - this.lastActiveTickMs) : 0;
			if (waitMs >= HESITATE_MIN_MS && waitMs <= HESITATE_MAX_MS && isCjk(this.getCurrentChar())) {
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
					this.decayWeakTarget(mPos);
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

			if (matchedNow > 0 && !this.sessionCompletedRecorded) {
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
				this.togglePref("showCodeHint", STORAGE_KEYS.showCode);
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
				if (this.directBuffer) this.commitDirectCandidate(0);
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
				this.ensureCodesLoaded();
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
					if (cands.length === 1) this.commitDirectCandidate(0);
				}
				this.scheduleMoveInputBox();
				return;
			}

			if (e.key.length === 1) {
				e.preventDefault();
				this.sessionKeystrokes += 1;
				if (this.directBuffer) {
					this.commitDirectCandidate(0);
					if (this.isArticleFinished()) return;
				}
				const mapped = mapDirectPunctuation(e.key, this.getCurrentChar());
				const rem = this.applyTypedText(mapped);
				this.directError = rem ? `误输入「${rem}」，目标「${this.getCurrentChar()}」` : "";
			}
		},

		onEnterKey() {
			if (!this.isComposing) this.inputtext = "";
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
			this.progress = 0;
			this.resetSessionMetrics();
			this.advanceSkippable();
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		toggleDrawer(prop) {
			const next = !this[prop];
			if (next) {
				if (prop !== "showStatsPanel") this.showStatsPanel = false;
				if (prop !== "showPhraseList") this.showPhraseList = false;
				if (prop !== "showFusionPanel") this.showFusionPanel = false;
				if (prop !== "showEditor" && prop !== "showPhraseList") this.showEditor = false;
				if (prop === "showFusionPanel") this.fusionError = "";
			}
			this[prop] = next;
			this.$nextTick(() => this.scheduleMoveInputBox());
		},

		togglePhraseList() { this.toggleDrawer("showPhraseList"); },
		toggleFusionPanel() { this.toggleDrawer("showFusionPanel"); },
		toggleStatsPanel() { this.toggleDrawer("showStatsPanel"); },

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
			writeStr(STORAGE_KEYS.customHfWords, this.fusionCustomWords || "");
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
				this.scheduleMoveInputBox();
				if (this.$refs.fusionPanel && typeof this.$refs.fusionPanel.scrollIntoView === "function") {
					this.$refs.fusionPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
				}
				if (this.$refs.fusionCustomInput) this.$refs.fusionCustomInput.focus();
			});
		},

		collectFusionTargets() {
			this.onCustomHfWordsChange();
			const customList = parseCustomWordList(this.fusionCustomWords);
			const selectedSet = new Set(customList);
			for (const grp of this.highFreqGroups) {
				if (this.fusionSelectedGroupIds.includes(grp.id)) {
					for (const w of grp.words || []) selectedSet.add(w);
				}
			}
			return { customList, allTargets: Array.from(selectedSet) };
		},

		upsertCustomArticle(articleObj, { switchMode = false } = {}) {
			const idx = this.customArticles.findIndex(a => a.id === articleObj.id);
			if (idx >= 0) {
				this.customArticles.splice(idx, 1, { ...this.customArticles[idx], ...articleObj });
			} else {
				this.customArticles.push(articleObj);
			}
			this.currentArticleId = articleObj.id;
			this.progressMap[articleObj.id] = 0;
			writeJson(STORAGE_KEYS.customArticles, this.customArticles);
			writeJson(STORAGE_KEYS.progress, this.progressMap);
			this.showFusionPanel = false;
			this.showEditor = false;
			this.fusionError = "";
			this.touchLocalState(true);
			if (switchMode) this.setMode("article");
			this.loadArticle(articleObj.id);
		},

		saveGeneratedFusionArticle(title, body, category = "高频融合", fixedId = "") {
			const id = fixedId || `custom_hf_${Date.now()}`;
			this.upsertCustomArticle({ id, title, category, text: body });
		},

		generateReinforceFromArticle() {
			const topWords = this.articlePhraseStats.uniquePhrases.slice(0, 24).map(p => p.word);
			if (!topWords.length) return;
			const curr = this.getCurrentArticle();
			const baseTitle = curr ? curr.title : "当前篇目";
			this.fusionCustomWords = topWords.join(" ");
			this.onCustomHfWordsChange();
			const { body } = buildFusionArticleContent({
				fusionMode: "contextual",
				fusionSentences: this.fusionSentences,
				allTargets: topWords,
				customList: topWords,
				targetLength: 380,
			});
			const title = `高频强化 · ${baseTitle}`;
			const normalizedBody = body.replace(/^[^\n]+/, title);
			this.saveGeneratedFusionArticle(title, normalizedBody);
		},

		generateWeakDrillFromSession(useGlobal = false) {
			const pool = !useGlobal && this.sessionWeakList.length
				? [...this.sessionWeakList]
				: this.getTopWeakTokens(18).map(item => item.token);
			if (!pool.length) return;
			const { body } = buildFusionArticleContent({
				fusionMode: "contextual",
				fusionSentences: this.fusionSentences,
				allTargets: pool,
				customList: pool,
				targetLength: 340,
			});
			const title = `生疏字词特训（${pool.slice(0, 4).join("·")}${pool.length > 4 ? "等" : ""}）`;
			this.showStatsPanel = false;
			this.saveGeneratedFusionArticle(title, body.replace(/^[^\n]+/, title), "生疏特训", "custom_weak_drill");
		},

		generateFusionArticle() {
			const { customList, allTargets } = this.collectFusionTargets();
			if (allTargets.length === 0) {
				this.fusionError = "请至少勾选一个高频词库，或输入至少一个 2 字以上的中文词语。";
				return;
			}
			this.fusionError = "";
			const baseArticle = this.fusionMode === "interleave"
				? (this.getAllArticles().find(a => a.id === this.fusionBaseArticleId) || this.builtinArticles[0])
				: null;
			const { title, body } = buildFusionArticleContent({
				fusionMode: this.fusionMode,
				baseArticle,
				fusionSentences: this.fusionSentences,
				allTargets,
				customList,
				targetLength: this.fusionTargetLength,
			});
			this.saveGeneratedFusionArticle(title, body);
		},

		openEditor(asNew) {
			if (this.showEditor && this.editorIsNew === asNew) {
				this.showEditor = false;
				this.$nextTick(() => this.scheduleMoveInputBox());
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
			const editingCurrent = !this.editorIsNew && this.isCustomCurrent();
			const id = editingCurrent ? this.currentArticleId : `custom_${Date.now()}`;
			this.upsertCustomArticle({ id, title: cleanTitle, category: "自定义文章", text: cleanText });
		},

		deleteCurrentCustomArticle() {
			if (!this.isCustomCurrent()) return;
			const delId = this.currentArticleId;
			this.customArticles = this.customArticles.filter(a => a.id !== delId);
			delete this.progressMap[delId];
			delete this.completedMap[delId];
			writeJson(STORAGE_KEYS.customArticles, this.customArticles);
			writeJson(STORAGE_KEYS.progress, this.progressMap);
			writeJson(STORAGE_KEYS.completed, this.completedMap);
			this.showEditor = false;
			this.touchLocalState(true);
			this.loadArticle(this.builtinArticles[0].id);
		},
	};
}
