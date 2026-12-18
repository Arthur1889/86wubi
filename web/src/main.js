/** Application composition root and deterministic Alpine.js ES-module bootstrapper. */

import { CS_ID_MATRIX, QWERTY_ROWS, STORAGE_KEYS } from "./constants.js";
import { loadCharCodes, loadCoreData } from "./data/loader.js";
import { buildCharRankMap, buildDirectEngineIndex } from "./engine/codec.js";
import { createArticleMethods } from "./features/article.js";
import { createCheatsheetMethods } from "./features/cheatsheet.js";
import { createLookupMethods } from "./features/lookup.js";
import { createRadicalMethods } from "./features/radical.js";
import { createStatsMethods } from "./features/stats.js";
import {
	migrateLegacyCustomArticle,
	readBool,
	readJson,
	readStr,
	writeBool,
	writeStr,
} from "./store/storage.js";
import { createSyncMethods } from "./store/sync.js";

function createWubiApp(coreData, codesPromise) {
	const data = { ...coreData, charCodes: {} };
	const cachedSet = new Set(data.cachedChars || "");
	const keyMap = Object.fromEntries((data.keys || []).map(k => [k.key, k]));
	const charRankMap = buildCharRankMap(data.articles || []);

	const rawCustomArticles = readJson(STORAGE_KEYS.customArticles, []);
	const rawProgressMap = readJson(STORAGE_KEYS.progress, {});
	const migrated = migrateLegacyCustomArticle(data.articles || [], rawCustomArticles, rawProgressMap);

	return {
		mode: readStr(STORAGE_KEYS.mode, "article"),
		darkMode: readStr(STORAGE_KEYS.dark, "0") === "1",
		fontSize: readStr(STORAGE_KEYS.fontSize, "md"),
		focusMode: false,
		_initialized: false,

		codesLoaded: false,
		codesRevision: 0,
		syncRevision: 0,
		articleVersion: 0,

		// Input engine & layout prefs
		inputMode: readStr(STORAGE_KEYS.inputMode, "ime"),
		autoCommitUnique4: readBool(STORAGE_KEYS.autoCommit4, true),
		inputDockMode: readStr(STORAGE_KEYS.inputDock, "top"),
		showArticleKb: readStr(STORAGE_KEYS.showArticleKb, "0") === "1",
		inputFocused: false,
		directBuffer: "",
		directError: "",
		directCodeMap: new Map(),
		charCollisionMap: new Map(),

		// Article mode state
		builtinArticles: data.articles || [],
		customArticles: migrated.customArticles,
		progressMap: migrated.progressMap,
		completedMap: readJson(STORAGE_KEYS.completed, {}),
		weakCharsMap: readJson(STORAGE_KEYS.weakChars, {}),
		weakDismissedMap: readJson(STORAGE_KEYS.weakDismissed, {}),
		practiceHistory: readJson(STORAGE_KEYS.history, []),
		currentArticleId: readStr(STORAGE_KEYS.selectedArticle, data.articles?.[0]?.id || "bingdeng"),
		target: "",
		progress: 0,
		inputtext: "",
		isComposing: false,
		showDecompImg: readBool(STORAGE_KEYS.showImg, true),
		showCodeHint: readBool(STORAGE_KEYS.showCode, true),
		skipPunct: readStr(STORAGE_KEYS.skipPunct, "0") === "1",
		highlightPhrases: readBool(STORAGE_KEYS.highlightPhrases, true),
		showPhraseHint: readBool(STORAGE_KEYS.showPhraseHint, true),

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
		showLevelRef: true,
		showCompleteLevelRef: false,
		fusionMode: "contextual",
		fusionSelectedGroupIds: (data.highFreqGroups || []).map(g => g.id),
		fusionCustomWords: readStr(STORAGE_KEYS.customHfWords, ""),
		fusionTargetLength: 420,
		fusionBaseArticleId: (data.articles || []).find(a => a.id === "chun")?.id || (data.articles?.[0]?.id || ""),
		fusionError: "",

		// Custom article / editor drawer
		showEditor: false,
		editorTitle: "",
		editorContent: "",
		editorIsNew: false,
		editorError: "",

		// Typing metrics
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
		cursorErrFlash: false,
		cursorErrTimer: null,

		// Cloud sync state
		syncProfileId: readStr(STORAGE_KEYS.syncProfile, "default"),
		stateUpdatedAt: Number(readStr(STORAGE_KEYS.stateUpdatedAt, "0")),
		lastCloudPullMs: 0,
		syncStatus: "idle",
		syncMessage: "",
		syncTimerId: null,
		importExportMsg: "",

		// Radical practice state
		radicalScope: readStr(STORAGE_KEYS.radicalScope, "all"),
		showRadicalHint: readBool(STORAGE_KEYS.radicalHint, true),
		showKeyboardMap: readBool(STORAGE_KEYS.showKb, true),
		radicalPool: [],
		radicalMistakes: readJson(STORAGE_KEYS.radicalMistakes, []),
		radicalItemStats: readJson(STORAGE_KEYS.radicalItemStats, {}),
		radicalUpdatedAt: Number(readStr(STORAGE_KEYS.radicalUpdatedAt, "0")),
		currentPrompt: null,
		radicalState: "",
		radicalMessage: "",
		highlightKey: "",
		wrongKey: "",
		imeBlockedWarn: false,
		radicalStats: { correct: 0, total: 0, streak: 0, bestStreak: 0 },
		nextPromptTimer: null,

		// Lookup state
		lookupQuery: "",
		selectedLookupKey: "g",
		lookupToast: "",
		lookupToastTimer: null,

		// Cheatsheet state
		cheatsheetSection: "all",
		cheatsheetZone: "all",
		cheatsheetQuery: "",
		cheatsheetL2View: "grouped",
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
		csBriefBuiltForRev: -1,
		csIdMatrix: CS_ID_MATRIX,
		qwertyRows: QWERTY_ROWS,

		rebuildDirectEngineIndex() {
			const idx = buildDirectEngineIndex(data.charCodes, this.hfWordSet, charRankMap);
			this.directCodeMap = idx.directCodeMap;
			this.charCollisionMap = idx.charCollisionMap;
		},

		async ensureCodesLoaded() {
			if (this.codesLoaded) return;
			const codes = await codesPromise;
			if (!this.codesLoaded) {
				data.charCodes = codes || {};
				this.codesLoaded = true;
				this.codesRevision += 1;
				this.rebuildDirectEngineIndex();
				this.analyzeTargetPhrases();
				if (this.mode === "cheatsheet") {
					this.ensureCheatsheetBriefIndex();
				} else {
					const scheduleIdle = typeof requestIdleCallback === "function"
						? cb => requestIdleCallback(cb, { timeout: 1500 })
						: cb => setTimeout(cb, 200);
					scheduleIdle(() => this.ensureCheatsheetBriefIndex());
				}
			}
		},

		init() {
			if (this._initialized) return;
			this._initialized = true;
			this.applyDarkClass();
			this.rebuildHfIndex();
			this.buildCheatsheetBaseIndex();
			this.loadArticle(this.currentArticleId);
			this.rebuildRadicalPool();
			this.pullCloudState();
			this.ensureCodesLoaded();

			if (typeof ResizeObserver === "function") {
				const stage = document.getElementById("article-stage");
				if (stage) {
					const ro = new ResizeObserver(() => {
						if (this.mode === "article") this.scheduleMoveInputBox();
					});
					ro.observe(stage);
				}
			}

			window.addEventListener("resize", () => {
				if (this.mode === "article") this.scheduleMoveInputBox();
			});
			window.addEventListener("keydown", e => {
				if (e.key === "Escape" && this.focusMode) {
					this.focusMode = false;
					this.$nextTick(() => this.scheduleMoveInputBox());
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
			writeBool(STORAGE_KEYS.dark, this.darkMode);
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
				this.scheduleMoveInputBox();
				this.focusArticleInput();
			});
		},

		setMode(nextMode) {
			this.mode = nextMode;
			writeStr(STORAGE_KEYS.mode, nextMode);
			this.imeBlockedWarn = false;
			if (nextMode === "cheatsheet") {
				this.ensureCheatsheetBriefIndex();
			} else if (nextMode === "lookup") {
				this.ensureCodesLoaded();
			}
			if (nextMode === "article") {
				this.$nextTick(() => {
					this.scheduleMoveInputBox();
					this.focusArticleInput();
				});
			} else {
				this.stopIdleTicker();
			}
		},

		setInputMode(modeVal) {
			this.inputMode = modeVal === "builtin" ? "builtin" : "ime";
			writeStr(STORAGE_KEYS.inputMode, this.inputMode);
			if (this.inputMode === "builtin") this.ensureCodesLoaded();
			this.directBuffer = "";
			this.directError = "";
			this.inputtext = "";
			this.touchLocalState();
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		setInputDockMode(dockVal) {
			this.inputDockMode = (dockVal === "dock_top" || dockVal === "follow") ? dockVal : "top";
			writeStr(STORAGE_KEYS.inputDock, this.inputDockMode);
			this.touchLocalState();
			this.scheduleMoveInputBox();
			this.$nextTick(() => this.focusArticleInput());
		},

		setFontSize(sz) {
			this.fontSize = sz;
			writeStr(STORAGE_KEYS.fontSize, sz);
			this.touchLocalState();
			this.$nextTick(() => this.scheduleMoveInputBox());
		},

		togglePref(prop, storageKey) {
			this[prop] = !this[prop];
			writeBool(storageKey, this[prop]);
			if (prop === "skipPunct" && this.skipPunct) {
				this.advanceSkippable();
				if (this.sessionTyped >= 1 && this.isArticleFinished() && !this.sessionCompletedRecorded) {
					this.markArticleCompleted();
				}
			}
			this.touchLocalState();
			this.$nextTick(() => this.scheduleMoveInputBox());
		},

		...createArticleMethods(data, keyMap, cachedSet),
		...createStatsMethods(data),
		...createSyncMethods(),
		...createRadicalMethods(data, keyMap),
		...createLookupMethods(data, keyMap, cachedSet, charRankMap),
		...createCheatsheetMethods(data, keyMap, charRankMap),
	};
}

async function boot() {
	const codesPromise = loadCharCodes();
	const coreData = await loadCoreData();
	window.WubiApp = () => createWubiApp(coreData, codesPromise);

	if (document.readyState === "loading") {
		await new Promise(resolve => document.addEventListener("DOMContentLoaded", resolve, { once: true }));
	}
	await new Promise((resolve, reject) => {
		const s = document.createElement("script");
		s.src = "./vendor/alpinejs-3.12.2.js";
		s.onload = resolve;
		s.onerror = reject;
		document.head.appendChild(s);
	});
}

boot();
