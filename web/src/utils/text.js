/** Pure character classification and phrase-list parsing helpers. */

import { PUNCT_SET, STOP_CHARS, WHITESPACE_SET } from "../constants.js";

export function isSpaceChar(ch) {
	return !ch || WHITESPACE_SET.has(ch);
}

export function isStopWord(ch) {
	return !ch || STOP_CHARS.indexOf(ch) > -1;
}

export function isPunct(ch) {
	return Boolean(ch && PUNCT_SET.has(ch));
}

export function isCjk(ch) {
	return Boolean(ch && ch >= "\u4e00" && ch <= "\u9fff");
}

export function parseCustomWordList(raw) {
	if (!raw) return [];
	const tokens = raw.split(/[\s,，、;；|]+/).map(s => s.trim()).filter(Boolean);
	const seen = new Set();
	const out = [];
	for (const t of tokens) {
		const cjkOnly = Array.from(t).filter(isCjk).join("");
		if (cjkOnly.length >= 2 && !seen.has(cjkOnly)) {
			seen.add(cjkOnly);
			out.push(cjkOnly);
		}
	}
	return out;
}
