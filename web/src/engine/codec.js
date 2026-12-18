/** Pure 86 Wubi codec, phrase code rules, direct-engine lookup, and hint formatting. */

import { RANK_ARTICLE_IDS } from "../constants.js";
import { isCjk } from "../utils/text.js";

export function buildCharRankMap(articles) {
	const rankMap = new Map();
	let rank = 1;
	for (const id of RANK_ARTICLE_IDS) {
		const art = (articles || []).find(a => a.id === id);
		if (!art) continue;
		for (const ch of art.text || "") {
			if (isCjk(ch) && !rankMap.has(ch)) {
				rankMap.set(ch, rank++);
			}
		}
	}
	return rankMap;
}

export function getCharCodes(charCodes, ch) {
	return (charCodes && charCodes[ch]) || [];
}

export function getCharStandardCodes(charCodes, ch) {
	const raw = getCharCodes(charCodes, ch);
	const standard = raw.filter(c => !c.startsWith("z"));
	return standard.length ? standard : raw;
}

export function getCharFullCode(charCodes, ch) {
	const list = getCharStandardCodes(charCodes, ch);
	return list.length ? list[list.length - 1] : "";
}

/** Compute 86 Wubi phrase code (`2+2`, `1+1+2`, or `1+1+1+last1`). */
export function getPhraseCode(charCodes, word) {
	const chars = Array.from(word || "");
	if (chars.length < 2) return "";
	const codes = chars.map(ch => getCharFullCode(charCodes, ch));
	if (codes.some(c => !c)) return "";
	if (chars.length === 2) {
		return (codes[0].slice(0, 2) + codes[1].slice(0, 2)).slice(0, 4);
	}
	if (chars.length === 3) {
		return (codes[0][0] + codes[1][0] + codes[2].slice(0, 2)).slice(0, 4);
	}
	return (codes[0][0] + codes[1][0] + codes[2][0] + codes[codes.length - 1][0]).slice(0, 4);
}

/** Build reverse lookup maps (`code -> ranked entries`, `fullCode -> single chars`). */
export function buildDirectEngineIndex(charCodes, hfWordSet, charRankMap) {
	const codeMap = new Map();
	const collisionMap = new Map();

	const addEntry = (code, entry) => {
		if (!code) return;
		if (!codeMap.has(code)) codeMap.set(code, []);
		codeMap.get(code).push(entry);
	};

	for (const [ch, rawCodes] of Object.entries(charCodes || {})) {
		const rank = charRankMap.get(ch) ?? 100000;
		const std = getCharStandardCodes(charCodes, ch);
		const full = std.length ? std[std.length - 1] : "";
		if (full) {
			if (!collisionMap.has(full)) collisionMap.set(full, []);
			collisionMap.get(full).push({ text: ch, rank });
		}
		for (let i = 0; i < (rawCodes || []).length; i++) {
			addEntry(rawCodes[i], { text: ch, isPhrase: false, rank: rank + i * 20 });
		}
	}

	for (const word of hfWordSet || []) {
		const code = getPhraseCode(charCodes, word);
		if (code) {
			const firstCharRank = charRankMap.get(word[0]) ?? 50000;
			addEntry(code, { text: word, isPhrase: true, rank: Math.max(1, firstCharRank - 50) });
		}
	}

	for (const arr of codeMap.values()) {
		arr.sort((a, b) => a.rank - b.rank || (a.isPhrase === b.isPhrase ? 0 : (a.isPhrase ? -1 : 1)));
	}
	for (const arr of collisionMap.values()) {
		arr.sort((a, b) => a.rank - b.rank);
	}

	return { directCodeMap: codeMap, charCollisionMap: collisionMap };
}

/** Resolve candidate entries for a 1-4 letter buffer (supports `z` wildcard). */
export function queryDirectCandidates(directCodeMap, buffer) {
	const buf = (buffer || "").toLowerCase();
	if (!buf) return [];

	if (!buf.includes("z")) {
		return (directCodeMap.get(buf) || []).slice(0, 9);
	}

	const pattern = new RegExp(`^${buf.replace(/z/g, "[a-y]")}$`);
	const merged = [];
	const seen = new Set();
	for (const [code, entries] of directCodeMap.entries()) {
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
}

export function formatCharCodeHint(charCodes, keyMap, charCollisionMap, ch, codesLoaded = true) {
	if (!ch) return "";
	if (!codesLoaded && isCjk(ch)) return "正在加载码表...";
	const list = getCharStandardCodes(charCodes, ch);
	if (!list.length) {
		return isCjk(ch) ? "字典未收录单字编码" : `直接输入字符：${ch}`;
	}
	const firstKey = list[0][0];
	const keyObj = keyMap[firstKey];
	const zoneTxt = keyObj ? `${keyObj.pos} ${firstKey.toUpperCase()}(${keyObj.keyName})` : firstKey.toUpperCase();
	const full = list[list.length - 1];
	const peers = (charCollisionMap.get(full) || []).filter(p => p.text !== ch).slice(0, 2).map(p => p.text);
	const peerTxt = peers.length ? ` · 同码(${peers.join("")})` : "";
	if (list.length === 1) {
		return `编码 ${list[0]} · 首键 ${zoneTxt}${peerTxt}`;
	}
	return `简码 ${list.slice(0, -1).join("/")} / 全码 ${full} · 首键 ${zoneTxt}${peerTxt}`;
}
