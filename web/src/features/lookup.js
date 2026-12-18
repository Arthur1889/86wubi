/** Memoized radical, character decomposition, phrase, and code reverse lookup. */

import { RADICAL_ALIASES, STORAGE_KEYS } from "../constants.js";
import { getCharStandardCodes, getPhraseCode } from "../engine/codec.js";
import { writeJson } from "../store/storage.js";
import { isCjk, parseCustomWordList } from "../utils/text.js";

export function computeLookupResults({
	query,
	keys,
	keyMap,
	charCodes,
	cachedSet,
	directCodeMap,
	charCollisionMap,
}) {
	const q = (query || "").trim();
	if (!q) {
		return { hasQuery: false, matchedKeys: [], matchedChars: [], matchedPhrase: null, matchedByCode: [] };
	}
	const lower = q.toLowerCase();

	const matchedKeys = (keys || []).filter(k => {
		if (k.key === lower || k.pos === q) return true;
		if (k.keyName === q || k.level1 === q) return true;
		if (k.zoneName.includes(q) || k.mnemonic.includes(q)) return true;
		if ((k.radicals || []).some(r => r.glyph.includes(q) || r.label.includes(q))) return true;
		const aliases = RADICAL_ALIASES[k.key] || [];
		return aliases.some(a => a === q || (q.length >= 2 && a.includes(q)) || (a.length >= 2 && q.includes(a)));
	});

	const uniqueChars = [];
	const seenCh = new Set();
	for (const ch of Array.from(q)) {
		if (isCjk(ch) && !seenCh.has(ch)) {
			seenCh.add(ch);
			uniqueChars.push(ch);
			if (uniqueChars.length >= 16) break;
		}
	}

	const matchedChars = uniqueChars.map(ch => {
		const codes = getCharStandardCodes(charCodes, ch);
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
			? (charCollisionMap.get(full) || []).filter(p => p.text !== ch).slice(0, 5).map(p => p.text)
			: [];
		return {
			ch,
			codes,
			full,
			hasGif: cachedSet.has(ch),
			steps,
			peers,
		};
	});

	let matchedPhrase = null;
	const cjkArr = Array.from(q).filter(isCjk);
	if (cjkArr.length >= 2) {
		const word = cjkArr.join("");
		const pCode = getPhraseCode(charCodes, word);
		if (pCode) {
			const ruleDesc = cjkArr.length === 2
				? "二字词：第 1 字前两码 + 第 2 字前两码"
				: (cjkArr.length === 3
					? "三字词：第 1 字首码 + 第 2 字首码 + 第 3 字前两码"
					: "四字及以上：前 3 字首码 + 末字首码");
			matchedPhrase = { word, code: pCode, ruleDesc };
		}
	}

	let matchedByCode = [];
	if (/^[a-z]{1,4}$/.test(lower)) {
		const pushItem = (item, code, extraRank = 0) => {
			if (!matchedByCode.some(m => m.text === item.text && m.code === code)) {
				matchedByCode.push({ text: item.text, code, isPhrase: item.isPhrase, rank: item.rank + extraRank });
			}
		};
		if (lower.includes("z")) {
			const pattern = new RegExp(`^${lower.replace(/z/g, "[a-y]")}$`);
			for (const [code, entries] of directCodeMap.entries()) {
				if (!pattern.test(code)) continue;
				for (const item of entries) pushItem(item, code);
				if (matchedByCode.length >= 48) break;
			}
		} else {
			for (const item of directCodeMap.get(lower) || []) {
				pushItem(item, lower);
			}
			if (matchedByCode.length < 24) {
				for (const [code, entries] of directCodeMap.entries()) {
					if (code === lower || !code.startsWith(lower)) continue;
					for (const item of entries) pushItem(item, code, code.length * 10);
					if (matchedByCode.length >= 48) break;
				}
			}
		}
		matchedByCode.sort((a, b) => a.code.length - b.code.length || a.rank - b.rank);
		matchedByCode = matchedByCode.slice(0, 32);
	}

	return { hasQuery: true, matchedKeys, matchedChars, matchedPhrase, matchedByCode };
}

export function createLookupMethods(data, keyMap, cachedSet, charRankMap) {
	let cachedKey = "";
	let cachedRes = null;
	let cachedSampleKey = "";
	let cachedSampleList = [];

	return {
		openLookupFor(query = "") {
			if (typeof query === "string" && query.trim()) {
				this.lookupQuery = query.trim();
			}
			this.focusMode = false;
			this.ensureCodesLoaded();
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
			const cacheKey = `${letter}|${limit}|${this.codesRevision}`;
			if (cachedSampleKey === cacheKey) return cachedSampleList;

			const out = [];
			const seen = new Set();
			for (const [ch, rank] of charRankMap.entries()) {
				const codes = getCharStandardCodes(data.charCodes, ch);
				if (!codes.length) continue;
				const full = codes[codes.length - 1];
				if (full[0] === letter && !seen.has(ch)) {
					seen.add(ch);
					out.push({ ch, code: codes[0], full, rank });
				}
				if (out.length >= limit * 3) break;
			}
			out.sort((a, b) => a.code.length - b.code.length || a.rank - b.rank);
			cachedSampleKey = cacheKey;
			cachedSampleList = out.slice(0, limit);
			return cachedSampleList;
		},

		getLookupResults() {
			const cacheKey = `${this.lookupQuery}|${this.codesRevision}|${this.directCodeMap?.size || 0}`;
			if (cachedRes && cachedKey === cacheKey) return cachedRes;

			cachedKey = cacheKey;
			cachedRes = computeLookupResults({
				query: this.lookupQuery,
				keys: data.keys || [],
				keyMap,
				charCodes: data.charCodes,
				cachedSet,
				directCodeMap: this.directCodeMap,
				charCollisionMap: this.charCollisionMap,
			});
			return cachedRes;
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
			if (this.weakDismissedMap && this.weakDismissedMap[token]) {
				delete this.weakDismissedMap[token];
			}
			writeJson(STORAGE_KEYS.weakChars, this.weakCharsMap);
			if (token.length >= 2 && !parseCustomWordList(this.fusionCustomWords).includes(token)) {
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
	};
}
