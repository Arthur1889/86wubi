/** Safe localStorage persistence wrapper and legacy key migration. */

import { STORAGE_KEYS } from "../constants.js";

export function readStr(key, fallback = "") {
	try {
		const val = localStorage.getItem(key);
		return val !== null ? val : fallback;
	} catch (_) {
		return fallback;
	}
}

export function writeStr(key, val) {
	try {
		localStorage.setItem(key, String(val));
	} catch (_) {
		// Ignore storage errors under private browsing / quota pressure
	}
}

export function readBool(key, defaultValue = false) {
	const raw = readStr(key, "");
	if (!raw) return defaultValue;
	return raw !== "0";
}

export function writeBool(key, val) {
	writeStr(key, val ? "1" : "0");
}

export function readJson(key, fallback) {
	try {
		const raw = localStorage.getItem(key);
		return raw ? JSON.parse(raw) : fallback;
	} catch (_) {
		return fallback;
	}
}

export function writeJson(key, val) {
	try {
		localStorage.setItem(key, JSON.stringify(val));
	} catch (_) {
		// Ignore storage errors
	}
}

export function removeKey(key) {
	try {
		localStorage.removeItem(key);
	} catch (_) {
		// Ignore storage errors
	}
}

/** Migrate pre-v1 single-article `target`/`progress` keys if present. */
export function migrateLegacyCustomArticle(builtinArticles, customArticles, progressMap) {
	const legacyTarget = readStr("target", "");
	if (!legacyTarget) return { customArticles, progressMap, changed: false };

	let nextCustom = customArticles;
	let nextProgress = progressMap;
	if (customArticles.length === 0) {
		const matched = builtinArticles.find(a => a.text === legacyTarget.trim());
		if (!matched) {
			const legacyId = "custom_legacy";
			nextCustom = [
				...customArticles,
				{
					id: legacyId,
					title: "此前自定义文章",
					category: "自定义文章",
					text: legacyTarget,
				},
			];
			nextProgress = {
				...progressMap,
				[legacyId]: Number(readStr("progress", "0")) || 0,
			};
			writeJson(STORAGE_KEYS.customArticles, nextCustom);
			writeJson(STORAGE_KEYS.progress, nextProgress);
		}
	}
	removeKey("target");
	removeKey("progress");
	return { customArticles: nextCustom, progressMap: nextProgress, changed: true };
}
