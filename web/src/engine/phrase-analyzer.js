/** Pure longest-match high-frequency phrase tokenizer and article segment builder. */

import { isCjk, parseCustomWordList } from "../utils/text.js";
import { getPhraseCode } from "./codec.js";

export function buildHfIndex(highFreqGroups, customWordsRaw) {
	const set = new Set();
	const groupMap = {};
	let maxLen = 2;

	for (const grp of highFreqGroups || []) {
		for (const w of grp.words || []) {
			set.add(w);
			if (!groupMap[w]) groupMap[w] = grp.name;
			if (w.length > maxLen) maxLen = w.length;
		}
	}
	for (const cw of parseCustomWordList(customWordsRaw || "")) {
		set.add(cw);
		groupMap[cw] = "自定义重点词";
		if (cw.length > maxLen) maxLen = cw.length;
	}
	return { hfWordSet: set, hfGroupMap: groupMap, hfMaxLen: maxLen };
}

export function analyzeTextPhrases(text, hfWordSet, hfGroupMap, hfMaxLen, charCodes) {
	const src = text || "";
	const tokens = [];
	const charMap = {};
	const freq = new Map();
	let plainBuf = "";
	let plainStart = 0;
	let totalOccurrences = 0;
	let phraseCharCount = 0;
	let cjkCharCount = 0;

	for (let idx = 0; idx < src.length; idx++) {
		if (isCjk(src[idx])) cjkCharCount += 1;
	}

	const flushPlain = endIdx => {
		if (!plainBuf) return;
		tokens.push({ text: plainBuf, start: plainStart, end: endIdx, isPhrase: false, code: "" });
		plainBuf = "";
	};

	let i = 0;
	while (i < src.length) {
		let matched = "";
		const upper = Math.min(hfMaxLen, src.length - i);
		for (let len = upper; len >= 2; len--) {
			const sub = src.slice(i, i + len);
			if (hfWordSet.has(sub)) {
				matched = sub;
				break;
			}
		}
		if (matched) {
			flushPlain(i);
			const code = getPhraseCode(charCodes, matched);
			const tok = {
				text: matched,
				start: i,
				end: i + matched.length,
				isPhrase: true,
				code,
				groupName: hfGroupMap[matched] || "高频词汇",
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
			plainBuf += src[i];
			i += 1;
		}
	}
	flushPlain(src.length);

	const uniquePhrases = Array.from(freq.values()).sort(
		(a, b) => b.count - a.count || a.firstIndex - b.firstIndex
	);
	const coveragePct = cjkCharCount ? Math.min(100, Math.round((phraseCharCount / cjkCharCount) * 100)) : 0;
	return {
		articleTokens: tokens,
		charPhraseMap: charMap,
		articlePhraseStats: { totalOccurrences, phraseCharCount, cjkCharCount, coveragePct, uniquePhrases },
	};
}

export function buildArticleSegments(articleTokens, charPhraseMap, progress, targetLength, highlightPhrases, isDone) {
	const rangeStart = isDone ? 0 : Math.min(targetLength, progress + 1);
	const rangeEnd = isDone ? progress : targetLength;
	if (rangeStart >= rangeEnd) return [];

	const active = progress < targetLength ? charPhraseMap[progress] : null;
	const baseCls = isDone ? "text-done" : "text-todo";
	const out = [];

	for (const tok of articleTokens || []) {
		if (tok.end <= rangeStart) continue;
		if (tok.start >= rangeEnd) break;
		const s = Math.max(tok.start, rangeStart);
		const e = Math.min(tok.end, rangeEnd);
		const slice = tok.text.slice(s - tok.start, e - tok.start);
		let cls = baseCls;
		let title = "";
		if (tok.isPhrase && highlightPhrases) {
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
}
