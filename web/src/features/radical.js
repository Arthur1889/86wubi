/** Radical & level-1 brief-code SRS drill feature module. */

import { STORAGE_KEYS } from "../constants.js";
import { writeJson, writeStr } from "../store/storage.js";

export function createRadicalMethods(data, keyMap) {
	return {
		getKeyInfo(letter) {
			return keyMap[letter] || null;
		},

		changeRadicalScope(scope) {
			this.radicalScope = scope;
			writeStr(STORAGE_KEYS.radicalScope, scope);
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
					mnemonic: k.mnemonic,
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
						zone: k.zone,
						zoneName: k.zoneName,
						keyName: k.keyName,
						mnemonic: k.mnemonic,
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

		getPromptWeight(p) {
			const stat = this.radicalItemStats[p.uid];
			if (!stat) return 1.4;
			const wrong = stat.wrong || 0;
			const correct = stat.correct || 0;
			return Math.max(0.35, 1 + wrong * 2.5 - Math.min(0.65, correct * 0.12));
		},

		pickNextRadical(clearStatus = false) {
			if (this.radicalPool.length === 0 && this.radicalScope === "mistakes") {
				this.radicalScope = "all";
				writeStr(STORAGE_KEYS.radicalScope, "all");
				this.radicalPool = this.buildPromptsForScope("all");
			}
			if (!this.radicalPool.length) {
				this.currentPrompt = null;
				return;
			}
			let candidates = this.radicalPool;
			if (candidates.length > 1 && this.currentPrompt) {
				candidates = candidates.filter(p => p.uid !== this.currentPrompt.uid);
			}
			const weights = candidates.map(p => this.getPromptWeight(p));
			const totalW = weights.reduce((a, b) => a + b, 0);
			let roll = Math.random() * totalW;
			let pick = candidates[candidates.length - 1];
			for (let i = 0; i < candidates.length; i++) {
				roll -= weights[i];
				if (roll <= 0) {
					pick = candidates[i];
					break;
				}
			}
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
			const itemStat = this.radicalItemStats[p.uid] || { correct: 0, wrong: 0 };
			this.radicalUpdatedAt = Date.now();

			if (letter === p.key) {
				this.radicalStats.correct += 1;
				this.radicalStats.streak += 1;
				if (this.radicalStats.streak > this.radicalStats.bestStreak) {
					this.radicalStats.bestStreak = this.radicalStats.streak;
				}
				itemStat.correct = (itemStat.correct || 0) + 1;
				this.radicalItemStats[p.uid] = itemStat;
				writeJson(STORAGE_KEYS.radicalItemStats, this.radicalItemStats);

				this.radicalState = "ok";
				this.highlightKey = p.key;
				this.wrongKey = "";
				this.radicalMessage = `正确！${p.key.toUpperCase()} 键（${p.keyName}）｜${p.mnemonic}`;

				if (this.radicalScope === "mistakes") {
					this.radicalMistakes = this.radicalMistakes.filter(m => m.uid !== p.uid);
					writeJson(STORAGE_KEYS.radicalMistakes, this.radicalMistakes);
					this.radicalPool = [...this.radicalMistakes];
				}
				this.touchLocalState();

				this.nextPromptTimer = setTimeout(() => {
					this.nextPromptTimer = null;
					this.pickNextRadical(true);
				}, 380);
			} else {
				this.radicalStats.streak = 0;
				itemStat.wrong = (itemStat.wrong || 0) + 1;
				this.radicalItemStats[p.uid] = itemStat;
				writeJson(STORAGE_KEYS.radicalItemStats, this.radicalItemStats);

				this.radicalState = "err";
				this.wrongKey = letter;
				this.highlightKey = p.key;
				this.radicalMessage = `按了 ${letter.toUpperCase()}，正确键位是 ${p.key.toUpperCase()}（${p.pos} ${p.zoneName}·${p.keyName}）｜${p.mnemonic}`;

				if (!this.radicalMistakes.some(m => m.uid === p.uid)) {
					this.radicalMistakes.push(p);
					writeJson(STORAGE_KEYS.radicalMistakes, this.radicalMistakes);
				}
				this.touchLocalState();
			}
		},

		getRadicalAccuracy() {
			if (!this.radicalStats.total) return "100%";
			return `${Math.round((this.radicalStats.correct / this.radicalStats.total) * 100)}%`;
		},

		resetRadicalStats() {
			this.radicalStats = { correct: 0, total: 0, streak: 0, bestStreak: 0 };
			this.radicalMistakes = [];
			this.radicalItemStats = {};
			this.radicalUpdatedAt = Date.now();
			writeJson(STORAGE_KEYS.radicalMistakes, []);
			writeJson(STORAGE_KEYS.radicalItemStats, {});
			this.touchLocalState(true);
			this.rebuildRadicalPool();
		},
	};
}
