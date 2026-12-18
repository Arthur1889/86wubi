/** Cheatsheet & level 1-3 brief codes index (lazy-built for fast startup) + memoized views. */

import { getCharFullCode } from "../engine/codec.js";
import { buildBriefDrillArticle } from "../engine/fusion.js";

export function createCheatsheetMethods(data, keyMap, charRankMap) {
	let cachedL3Key = "";
	let cachedL3Val = { items: [], total: 0, hasMore: false };

	return {
		/** Build lightweight zone & level-1 structures immediately from `core.json`. */
		buildCheatsheetBaseIndex() {
			const keys = data.keys || [];
			const zonesMap = new Map();
			for (const k of keys) {
				if (!zonesMap.has(k.zone)) {
					zonesMap.set(k.zone, { zone: k.zone, zoneName: k.zoneName, keys: [] });
				}
				zonesMap.get(k.zone).keys.push(k);
			}
			this.csZoneGroups = Array.from(zonesMap.values());
			this.csLevel1 = keys.map(k => ({
				key: k.key,
				code: k.key,
				pos: k.pos,
				zone: k.zone,
				zoneName: k.zoneName,
				keyName: k.keyName,
				ch: k.level1,
				fullCode: getCharFullCode(data.charCodes, k.level1),
			}));
		},

		/** Build level-2 (616) and level-3 (5,173) tables lazily once `charCodes` is available. */
		ensureCheatsheetBriefIndex() {
			if (this.csBriefBuiltForRev === this.codesRevision && this.codesRevision > 0) {
				return;
			}
			if (!this.codesLoaded) {
				this.ensureCodesLoaded();
				return;
			}
			const keys = data.keys || [];
			const orderMap = new Map();
			keys.forEach((k, idx) => orderMap.set(k.key, idx));

			// Refresh fullCode on csLevel1 now that full codes are loaded
			this.csLevel1 = keys.map(k => ({
				key: k.key,
				code: k.key,
				pos: k.pos,
				zone: k.zone,
				zoneName: k.zoneName,
				keyName: k.keyName,
				ch: k.level1,
				fullCode: getCharFullCode(data.charCodes, k.level1),
			}));

			const level2List = [];
			const level2ByKey = {};
			const cellMap = new Map();
			const level3List = [];
			const level3ByKey = {};
			const keyCounts = {};

			for (const k of keys) {
				level2ByKey[k.key] = [];
				level3ByKey[k.key] = [];
				keyCounts[k.key] = { total: 0, strict: 0 };
			}

			for (const [ch, rawCodes] of Object.entries(data.charCodes || {})) {
				const codes = (rawCodes || []).filter(c => /^[a-y]{1,4}$/.test(c));
				if (!codes.length) continue;
				const fullCode = codes[codes.length - 1];
				const shortest = codes[0];
				const rank = charRankMap.get(ch) ?? 999999;
				const has4 = codes.some(c => c.length === 4);

				for (const c of codes) {
					const fk = c[0];
					const zone = keyMap[fk]?.zone || 1;
					if (c.length === 2 && level2ByKey[fk]) {
						const item = { ch, code: c, firstKey: fk, secondKey: c[1], zone, fullCode, rank };
						level2List.push(item);
						level2ByKey[fk].push(item);
						if (!cellMap.has(c)) cellMap.set(c, item);
					} else if (c.length === 3 && level3ByKey[fk]) {
						const shortCode = shortest.length < 3 ? shortest : "";
						const item = { ch, code: c, firstKey: fk, zone, fullCode, has4, shortCode, rank };
						level3List.push(item);
						level3ByKey[fk].push(item);
						keyCounts[fk].total += 1;
						if (has4) keyCounts[fk].strict += 1;
					}
				}
			}

			const sortKeyChar = (a, b) => {
				const la = Array.from(a);
				const lb = Array.from(b);
				const len = Math.min(la.length, lb.length);
				for (let i = 0; i < len; i++) {
					const oa = orderMap.get(la[i]) ?? 99;
					const ob = orderMap.get(lb[i]) ?? 99;
					if (oa !== ob) return oa - ob;
				}
				return a.localeCompare(b);
			};

			for (const k of keys) {
				level2ByKey[k.key].sort((a, b) => (orderMap.get(a.secondKey) ?? 99) - (orderMap.get(b.secondKey) ?? 99));
			}
			level2List.sort((a, b) => sortKeyChar(a.code, b.code));

			const sortL3 = (a, b) => {
				const cDiff = a.code.localeCompare(b.code);
				if (cDiff !== 0) return cDiff;
				if (a.has4 !== b.has4) return a.has4 ? -1 : 1;
				return a.rank - b.rank;
			};
			for (const k of keys) level3ByKey[k.key].sort(sortL3);
			level3List.sort(sortL3);

			this.csLevel2All = level2List;
			this.csLevel2ByKey = level2ByKey;
			this.csLevel2CellMap = cellMap;
			this.csLevel3All = level3List;
			this.csLevel3ByKey = level3ByKey;
			this.csLevel3KeyCounts = keyCounts;
			this.csBriefBuiltForRev = this.codesRevision;
		},

		setCheatsheetSection(sec) {
			this.cheatsheetSection = sec || "all";
			if (sec === "l3") this.cheatsheetL3Limit = 240;
		},

		setCheatsheetZone(z) {
			this.cheatsheetZone = z === "all" ? "all" : Number(z);
			if (this.cheatsheetZone !== "all" && this.cheatsheetL3Key !== "all") {
				const curZone = keyMap[this.cheatsheetL3Key]?.zone;
				if (curZone !== this.cheatsheetZone) {
					const firstInZone = (data.keys || []).find(k => k.zone === this.cheatsheetZone);
					if (firstInZone) this.cheatsheetL3Key = firstInZone.key;
				}
			}
		},

		getCheatsheetZoneGroups() {
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			return this.csZoneGroups
				.filter(g => this.cheatsheetZone === "all" || g.zone === Number(this.cheatsheetZone))
				.map(g => {
					const filteredKeys = !q ? g.keys : g.keys.filter(k =>
						k.key === q ||
						k.pos.includes(q) ||
						k.keyName.includes(q) ||
						k.level1.includes(q) ||
						k.mnemonic.toLowerCase().includes(q) ||
						k.zoneName.toLowerCase().includes(q) ||
						(k.radicals || []).some(r => r.glyph.includes(q) || r.label.toLowerCase().includes(q))
					);
					return { ...g, keys: filteredKeys };
				})
				.filter(g => g.keys.length > 0);
		},

		getCheatsheetLevel1() {
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			return this.csLevel1.filter(item => {
				if (this.cheatsheetZone !== "all" && item.zone !== Number(this.cheatsheetZone)) return false;
				if (!q) return true;
				return item.ch.includes(q) || item.key === q || item.pos.includes(q) || item.keyName.includes(q) || item.fullCode.includes(q);
			});
		},

		getCheatsheetLevel2Groups() {
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			const out = [];
			for (const k of data.keys || []) {
				if (this.cheatsheetZone !== "all" && k.zone !== Number(this.cheatsheetZone)) continue;
				const items = (this.csLevel2ByKey[k.key] || []).filter(it =>
					!q || it.ch.includes(q) || it.code.includes(q) || it.fullCode.includes(q)
				);
				if (items.length > 0) out.push({ keyInfo: k, items });
			}
			return out;
		},

		getCheatsheetMatrixKeys() {
			return data.keys || [];
		},

		getCheatsheetMatrixCell(rKey, cKey) {
			return this.csLevel2CellMap.get(`${rKey}${cKey}`) || null;
		},

		isCheatsheetCellDimmed(cell, rKey) {
			if (!cell) return false;
			if (this.cheatsheetZone !== "all" && keyMap[rKey]?.zone !== Number(this.cheatsheetZone)) return true;
			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			if (!q) return false;
			return !(cell.ch.includes(q) || cell.code.includes(q) || cell.fullCode.includes(q));
		},

		getCheatsheetLevel3Stats() {
			let total = 0;
			for (const k of data.keys || []) {
				if (this.cheatsheetZone !== "all" && k.zone !== Number(this.cheatsheetZone)) continue;
				const c = this.csLevel3KeyCounts[k.key];
				if (c) total += this.cheatsheetL3Strict ? c.strict : c.total;
			}
			return total;
		},

		getCheatsheetLevel3KeyList() {
			return (data.keys || [])
				.filter(k => this.cheatsheetZone === "all" || k.zone === Number(this.cheatsheetZone))
				.map(k => ({
					key: k.key,
					zone: k.zone,
					count: this.cheatsheetL3Strict
						? (this.csLevel3KeyCounts[k.key]?.strict || 0)
						: (this.csLevel3KeyCounts[k.key]?.total || 0),
				}));
		},

		getCheatsheetLevel3View() {
			const cacheKey = [
				this.csBriefBuiltForRev,
				this.cheatsheetQuery,
				this.cheatsheetZone,
				this.cheatsheetL3Strict,
				this.cheatsheetL3Key,
				this.cheatsheetL3Limit,
			].join("|");
			if (cachedL3Key === cacheKey) return cachedL3Val;

			const q = (this.cheatsheetQuery || "").trim().toLowerCase();
			let pool;
			if (q) {
				pool = this.csLevel3All.filter(it => {
					if (this.cheatsheetZone !== "all" && it.zone !== Number(this.cheatsheetZone)) return false;
					if (this.cheatsheetL3Strict && !it.has4) return false;
					return it.ch.includes(q) || it.code.includes(q) || it.fullCode.includes(q);
				});
				const limit = this.cheatsheetL3Limit;
				cachedL3Val = { items: pool.slice(0, limit), total: pool.length, hasMore: pool.length > limit };
			} else if (this.cheatsheetL3Key !== "all") {
				const raw = this.csLevel3ByKey[this.cheatsheetL3Key] || [];
				pool = this.cheatsheetL3Strict ? raw.filter(it => it.has4) : raw;
				cachedL3Val = { items: pool, total: pool.length, hasMore: false };
			} else {
				pool = this.csLevel3All.filter(it => {
					if (this.cheatsheetZone !== "all" && it.zone !== Number(this.cheatsheetZone)) return false;
					if (this.cheatsheetL3Strict && !it.has4) return false;
					return true;
				});
				const limit = this.cheatsheetL3Limit;
				cachedL3Val = { items: pool.slice(0, limit), total: pool.length, hasMore: pool.length > limit };
			}
			cachedL3Key = cacheKey;
			return cachedL3Val;
		},

		practiceLevel1FromCheatsheet() {
			this.changeRadicalScope("level1");
			this.setMode("radical");
		},

		generateBriefDrill(level = 2) {
			this.ensureCheatsheetBriefIndex();
			let chars = [];
			let label = "";
			if (level === 1) {
				chars = this.getCheatsheetLevel1().map(i => i.ch);
				if (!chars.length) chars = this.csLevel1.map(i => i.ch);
				label = this.cheatsheetZone === "all" ? "一级简码 25 字" : `第${this.cheatsheetZone}区一级简码`;
			} else {
				const groups = this.getCheatsheetLevel2Groups();
				const ranked = groups.flatMap(g => g.items).sort((a, b) => a.rank - b.rank).slice(0, 120);
				chars = ranked.map(i => i.ch);
				label = this.cheatsheetZone === "all"
					? `高频二级简码（前 ${chars.length} 字）`
					: `第${this.cheatsheetZone}区全部二级简码（${chars.length} 字）`;
			}
			if (!chars.length) return;
			const art = buildBriefDrillArticle({ level, label, chars });
			this.upsertCustomArticle(art, { switchMode: true });
		},
	};
}
