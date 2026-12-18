/** Pure state payload construction, multi-device merge, and HTTP cloud sync methods. */

import { STORAGE_KEYS } from "../constants.js";
import { writeBool, writeJson, writeStr } from "./storage.js";

export function buildSyncPayloadFromState(app) {
	return {
		version: 1,
		updatedAt: app.stateUpdatedAt || Date.now(),
		customArticles: app.customArticles,
		progressMap: app.progressMap,
		completedMap: app.completedMap,
		weakCharsMap: app.weakCharsMap,
		weakDismissedMap: app.weakDismissedMap || {},
		practiceHistory: app.practiceHistory,
		fusionCustomWords: app.fusionCustomWords,
		radicalMistakes: app.radicalMistakes,
		radicalItemStats: app.radicalItemStats,
		radicalUpdatedAt: app.radicalUpdatedAt || 0,
		prefs: {
			darkMode: app.darkMode,
			fontSize: app.fontSize,
			inputMode: app.inputMode,
			inputDockMode: app.inputDockMode,
			showArticleKb: app.showArticleKb,
		},
	};
}

function mergeCompletedRecord(l, r) {
	if (!l) return r;
	if (!r) return l;
	const remoteIsLatest = (r.lastAt || "") > (l.lastAt || "");
	const accCandidates = [l.bestAccuracy, r.bestAccuracy, l.lastAccuracy, r.lastAccuracy].filter(
		v => typeof v === "number"
	);
	return {
		count: Math.max(l.count || 0, r.count || 0),
		bestWpm: Math.max(l.bestWpm || 0, r.bestWpm || 0),
		lastWpm: remoteIsLatest ? r.lastWpm : l.lastWpm,
		lastAccuracy: remoteIsLatest ? (r.lastAccuracy ?? l.lastAccuracy ?? null) : (l.lastAccuracy ?? r.lastAccuracy ?? null),
		bestAccuracy: accCandidates.length ? Math.max(...accCandidates) : null,
		lastDurationSec: remoteIsLatest ? r.lastDurationSec : l.lastDurationSec,
		lastAt: remoteIsLatest ? r.lastAt : l.lastAt,
	};
}

/** Merge remote backup/cloud payload into `app` state cleanly. */
export function mergeSyncPayloadIntoState(app, remote, { persist = true } = {}) {
	if (!remote || typeof remote !== "object") return false;
	const localTs = Number(app.stateUpdatedAt || 0);
	const remoteTs = Number(remote.updatedAt || 0);
	const remoteNewer = remoteTs > localTs;

	if (Array.isArray(remote.customArticles)) {
		const byId = new Map();
		for (const a of app.customArticles || []) byId.set(a.id, a);
		for (const a of remote.customArticles) {
			if (a && a.id && (!byId.has(a.id) || remoteNewer)) byId.set(a.id, a);
		}
		app.customArticles = Array.from(byId.values());
		if (persist) writeJson(STORAGE_KEYS.customArticles, app.customArticles);
	}

	if (remote.progressMap && typeof remote.progressMap === "object") {
		for (const [k, v] of Object.entries(remote.progressMap)) {
			if (!(k in app.progressMap) || remoteNewer) {
				app.progressMap[k] = Number(v) || 0;
			}
		}
		if (persist) writeJson(STORAGE_KEYS.progress, app.progressMap);
	}

	if (remote.completedMap && typeof remote.completedMap === "object") {
		for (const [k, r] of Object.entries(remote.completedMap)) {
			app.completedMap[k] = mergeCompletedRecord(app.completedMap[k], r);
		}
		if (persist) writeJson(STORAGE_KEYS.completed, app.completedMap);
	}

	// Track explicit weak-token dismissals so mastered/cleared entries do not resurrect across devices
	const mergedDismissed = { ...(app.weakDismissedMap || {}) };
	if (remote.weakDismissedMap && typeof remote.weakDismissedMap === "object") {
		for (const [tok, ts] of Object.entries(remote.weakDismissedMap)) {
			mergedDismissed[tok] = Math.max(Number(mergedDismissed[tok] || 0), Number(ts || 0));
		}
	}
	app.weakDismissedMap = mergedDismissed;
	if (persist) writeJson(STORAGE_KEYS.weakDismissed, app.weakDismissedMap);

	let weakChanged = false;
	if (remote.weakCharsMap && typeof remote.weakCharsMap === "object") {
		for (const [k, r] of Object.entries(remote.weakCharsMap)) {
			const dismissedAt = Number(mergedDismissed[k] || 0);
			const remoteLastMs = r?.lastAt ? (Date.parse(r.lastAt) || remoteTs) : remoteTs;
			if (dismissedAt >= remoteLastMs) continue;
			const l = app.weakCharsMap[k];
			if (!l || (r?.count || 0) > (l?.count || 0)) {
				app.weakCharsMap[k] = r;
				weakChanged = true;
			}
		}
	}
	if (app.weakCharsMap && typeof app.weakCharsMap === "object") {
		for (const [k, l] of Object.entries(app.weakCharsMap)) {
			const dismissedAt = Number(mergedDismissed[k] || 0);
			const localLastMs = l?.lastAt ? (Date.parse(l.lastAt) || localTs) : localTs;
			if (dismissedAt >= localLastMs) {
				delete app.weakCharsMap[k];
				weakChanged = true;
			}
		}
	}
	if (persist && weakChanged) writeJson(STORAGE_KEYS.weakChars, app.weakCharsMap);

	if (Array.isArray(remote.practiceHistory)) {
		const seen = new Set();
		const merged = [];
		for (const h of [...(app.practiceHistory || []), ...remote.practiceHistory]) {
			if (!h || !h.ts) continue;
			const key = `${h.ts}_${h.id}`;
			if (seen.has(key)) continue;
			seen.add(key);
			merged.push(h);
		}
		merged.sort((a, b) => b.ts - a.ts);
		app.practiceHistory = merged.slice(0, 200);
		if (persist) writeJson(STORAGE_KEYS.history, app.practiceHistory);
	}

	let hfChanged = false;
	if (typeof remote.fusionCustomWords === "string" && remote.fusionCustomWords && (!app.fusionCustomWords || remoteNewer)) {
		app.fusionCustomWords = remote.fusionCustomWords;
		if (persist) writeStr(STORAGE_KEYS.customHfWords, app.fusionCustomWords);
		hfChanged = true;
	}

	const prevLocalRadTs = Number(app.radicalUpdatedAt || 0);
	const remoteRadTs = Number(remote.radicalUpdatedAt || 0);

	if (Array.isArray(remote.radicalMistakes)) {
		if (remoteRadTs > prevLocalRadTs) {
			app.radicalMistakes = remote.radicalMistakes.filter(m => m && m.uid);
			app.radicalUpdatedAt = remoteRadTs;
		} else if (!app.radicalMistakes.length && (!prevLocalRadTs || remoteRadTs >= prevLocalRadTs)) {
			const seenUid = new Set((app.radicalMistakes || []).map(m => m.uid));
			for (const m of remote.radicalMistakes) {
				if (m && m.uid && !seenUid.has(m.uid)) {
					app.radicalMistakes.push(m);
					seenUid.add(m.uid);
				}
			}
		}
		if (persist) writeJson(STORAGE_KEYS.radicalMistakes, app.radicalMistakes);
	}

	if (remote.radicalItemStats && typeof remote.radicalItemStats === "object") {
		if (remoteRadTs > prevLocalRadTs && Object.keys(remote.radicalItemStats).length === 0) {
			app.radicalItemStats = {};
			app.radicalUpdatedAt = remoteRadTs;
		} else if (prevLocalRadTs > remoteRadTs && Object.keys(app.radicalItemStats || {}).length === 0) {
			// Local explicitly cleared radical stats more recently than remote; do not resurrect.
		} else {
			for (const [uid, r] of Object.entries(remote.radicalItemStats)) {
				const l = app.radicalItemStats[uid];
				if (!l || ((r.correct || 0) + (r.wrong || 0)) > ((l.correct || 0) + (l.wrong || 0))) {
					app.radicalItemStats[uid] = r;
				}
			}
		}
		if (persist) writeJson(STORAGE_KEYS.radicalItemStats, app.radicalItemStats);
	}
	if (persist) writeStr(STORAGE_KEYS.radicalUpdatedAt, app.radicalUpdatedAt || 0);

	app.stateUpdatedAt = Math.max(localTs, remoteTs);
	if (persist) writeStr(STORAGE_KEYS.stateUpdatedAt, app.stateUpdatedAt);

	if (remote.prefs && typeof remote.prefs === "object" && remoteNewer) {
		const p = remote.prefs;
		if (typeof p.darkMode === "boolean") {
			app.darkMode = p.darkMode;
			if (persist) {
				writeBool(STORAGE_KEYS.dark, app.darkMode);
				if (typeof app.applyDarkClass === "function") app.applyDarkClass();
			}
		}
		if (typeof p.fontSize === "string" && ["sm", "md", "lg"].includes(p.fontSize)) {
			app.fontSize = p.fontSize;
			if (persist) writeStr(STORAGE_KEYS.fontSize, app.fontSize);
		}
		if (p.inputMode === "ime" || p.inputMode === "builtin") {
			app.inputMode = p.inputMode;
			if (persist) writeStr(STORAGE_KEYS.inputMode, app.inputMode);
		}
		if (["top", "dock_top", "follow"].includes(p.inputDockMode)) {
			app.inputDockMode = p.inputDockMode;
			if (persist) writeStr(STORAGE_KEYS.inputDock, app.inputDockMode);
		}
		if (typeof p.showArticleKb === "boolean") {
			app.showArticleKb = p.showArticleKb;
			if (persist) writeBool(STORAGE_KEYS.showArticleKb, app.showArticleKb);
		}
	}

	return { merged: true, hfChanged };
}

export function createSyncMethods() {
	return {
		buildSyncPayload() {
			return buildSyncPayloadFromState(this);
		},

		mergeSyncPayload(remote) {
			const res = mergeSyncPayloadIntoState(this, remote, { persist: true });
			if (!res) return false;
			if (res.hfChanged) {
				this.rebuildHfIndex();
				this.rebuildDirectEngineIndex();
				this.analyzeTargetPhrases();
			}
			this.syncRevision += 1;
			return true;
		},

		touchLocalState(immediateSync = false) {
			this.stateUpdatedAt = Date.now();
			this.syncRevision += 1;
			writeStr(STORAGE_KEYS.stateUpdatedAt, this.stateUpdatedAt);
			writeJson(STORAGE_KEYS.weakDismissed, this.weakDismissedMap || {});
			writeStr(STORAGE_KEYS.radicalUpdatedAt, this.radicalUpdatedAt || 0);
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
					writeStr(STORAGE_KEYS.stateUpdatedAt, this.stateUpdatedAt);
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
			writeStr(STORAGE_KEYS.syncProfile, clean);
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
	};
}
