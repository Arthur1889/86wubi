/** Typing stats, skill tier summary, streak calculation, and memoized view accessors. */

import { ZONE_NAMES } from "../constants.js";
import { getCharStandardCodes, getPhraseCode } from "../engine/codec.js";
import { formatDateKey } from "../utils/shuffle.js";

export const TYPING_LEVEL_TIERS = [
	{
		level: 1,
		shortTitle: "字根初识",
		tier: "Lv.1 · 字根初识",
		minWpm: 1,
		maxWpm: 19,
		nextTarget: 20,
		speedRange: "1 – 19 字/分",
		focus: "熟悉 25 键字根区位与一级简码，开始边拆边打",
		benchmark: "准确率 ≥ 90% · 熟记一/二级简码",
	},
	{
		level: 2,
		shortTitle: "拆字进阶",
		tier: "Lv.2 · 拆字进阶",
		minWpm: 20,
		maxWpm: 39,
		nextTarget: 40,
		speedRange: "20 – 39 字/分",
		focus: "常见字脱离提示稳定拆解，形成键位条件反射",
		benchmark: "准确率 ≥ 93% · 逐步二字词连打",
	},
	{
		level: 3,
		shortTitle: "熟练盲打",
		tier: "Lv.3 · 熟练盲打",
		minWpm: 40,
		maxWpm: 59,
		nextTarget: 60,
		speedRange: "40 – 59 字/分",
		focus: "日常沟通流畅盲打，可跟上常规思考输入节奏",
		benchmark: "准确率 ≥ 95% · 整词 ≥ 45% · 码长 < 2.8",
	},
	{
		level: 4,
		shortTitle: "高效高手",
		tier: "Lv.4 · 高效高手",
		minWpm: 60,
		maxWpm: 84,
		nextTarget: 85,
		speedRange: "60 – 84 字/分",
		focus: "整词连打与简码高度自动化，几乎无思索停顿",
		benchmark: "准确率 ≥ 97% · 击键 3.5+ · 码长 ≤ 2.4",
	},
	{
		level: 5,
		shortTitle: "极速大师",
		tier: "Lv.5 · 极速大师",
		minWpm: 85,
		maxWpm: null,
		nextTarget: 100,
		speedRange: "85+ 字/分",
		focus: "高强度跟打与高速文本录入游刃有余、节奏稳定",
		benchmark: "准确率 ≥ 98% · 击键 4.5+ · 高效简码整词",
	},
];

export function getTypingLevelMeta(wpmVal) {
	const w = Number(wpmVal) || 0;
	if (w <= 0) return { level: 0, tier: "待测水平", nextTarget: 20, progress: 0 };
	const match = TYPING_LEVEL_TIERS.find(t => t.maxWpm === null || w <= t.maxWpm) || TYPING_LEVEL_TIERS[TYPING_LEVEL_TIERS.length - 1];
	const floor = match.level === 1 ? 0 : match.minWpm;
	const progress = match.level === 5
		? 100
		: match.level === 1
			? Math.max(10, Math.round((w / 20) * 100))
			: Math.round(((w - floor) / (match.nextTarget - floor)) * 100);
	return {
		level: match.level,
		tier: match.tier,
		nextTarget: match.nextTarget,
		progress,
	};
}

export function getLevelStatusLabel(tierLevel, activeLevel) {
	const cur = Number(activeLevel) || 0;
	if (cur <= 0) return tierLevel === 1 ? "起步档" : "待冲击";
	if (tierLevel === cur) return "当前段位";
	if (tierLevel < cur) return "已达标";
	if (tierLevel === cur + 1) return "下一目标";
	return "待解锁";
}

/** Build level-reference card view models annotated against `activeLevel`. */
export function buildLevelRefCards(activeLevel) {
	const cur = Number(activeLevel) || 0;
	return TYPING_LEVEL_TIERS.map(item => ({
		...item,
		title: `Lv.${item.level} ${item.shortTitle}`,
		statusLabel: getLevelStatusLabel(item.level, cur),
		stateClass: cur === item.level
			? "current"
			: cur > item.level
				? "passed"
				: (cur > 0 && cur + 1 === item.level ? "next" : ""),
	}));
}

export function computeStreakDays(practiceHistory, completedMap, now = new Date()) {
	const days = new Set();
	for (const h of practiceHistory || []) {
		if (h && h.ts) days.add(formatDateKey(h.ts));
	}
	for (const rec of Object.values(completedMap || {})) {
		if (rec?.lastAt) days.add(rec.lastAt.slice(0, 10));
	}
	if (!days.size) return 0;

	let streak = 0;
	const cursor = new Date(now);
	for (let i = 0; i < 365; i++) {
		const key = formatDateKey(cursor);
		if (days.has(key)) {
			streak += 1;
		} else if (i > 0) {
			break;
		}
		cursor.setDate(cursor.getDate() - 1);
	}
	return streak;
}

export function computeTypingSkillSummary({
	practiceHistory,
	completedMap,
	weakCharsMap,
	radicalItemStats,
	radicalMistakes,
	sessionTyped,
	wpm,
	topWeakSample = [],
}) {
	const history = (practiceHistory || []).filter(h => h && typeof h.ts === "number");
	const validWpmList = history.filter(h => (h.wpm || 0) > 0);
	const recent5 = validWpmList.slice(0, 5);
	const prev5 = validWpmList.slice(5, 10);

	const avgWpm = recent5.length
		? Math.round(recent5.reduce((s, h) => s + (h.wpm || 0), 0) / recent5.length)
		: 0;
	const completedValues = Object.values(completedMap || {});
	const completedCount = completedValues.reduce((sum, v) => sum + (v?.count || 0), 0);
	const completedBest = Math.max(0, ...completedValues.map(v => v?.bestWpm || 0));
	const bestWpm = Math.max(completedBest, ...validWpmList.map(h => h.wpm || 0), 0);

	let trendText = "待积累更多对比成绩";
	let trendDir = "flat";
	if (recent5.length >= 2 && prev5.length >= 1) {
		const recentAvg = recent5.reduce((s, h) => s + (h.wpm || 0), 0) / recent5.length;
		const prevAvg = prev5.reduce((s, h) => s + (h.wpm || 0), 0) / prev5.length;
		const diff = Math.round(recentAvg - prevAvg);
		if (diff >= 3) {
			trendText = `↑ 近期提速 +${diff} 字/分`;
			trendDir = "up";
		} else if (diff <= -3) {
			trendText = `↓ 较前期波动 ${diff} 字/分`;
			trendDir = "down";
		} else {
			trendText = "→ 速度发挥平稳";
		}
	}

	const avg = (arr, pick, digits = 0) => {
		if (!arr.length) return null;
		const raw = arr.reduce((s, h) => s + pick(h), 0) / arr.length;
		return digits ? Number(raw.toFixed(digits)) : Math.round(raw);
	};

	const avgAccuracy = avg(recent5.filter(h => typeof h.accuracy === "number"), h => h.accuracy);
	const avgCharLen = avg(validWpmList.slice(0, 10).filter(h => (h.charLen || 0) > 0), h => h.charLen, 2);
	const avgKeyRate = avg(validWpmList.slice(0, 10).filter(h => (h.keyRate || 0) > 0), h => h.keyRate, 1);
	const avgPhraseRatio = avg(recent5.filter(h => (h.phraseRatio || 0) > 0), h => h.phraseRatio);

	let radCorrect = 0;
	let radWrong = 0;
	const zoneMistakeCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
	for (const st of Object.values(radicalItemStats || {})) {
		radCorrect += st?.correct || 0;
		radWrong += st?.wrong || 0;
	}
	for (const m of radicalMistakes || []) {
		if (m?.zone && zoneMistakeCounts[m.zone] !== undefined) {
			zoneMistakeCounts[m.zone] += 1;
		}
	}
	const radTotal = radCorrect + radWrong;
	const radAccuracy = radTotal > 0 ? Math.round((radCorrect / radTotal) * 100) : null;
	const weakestZoneEntry = Object.entries(zoneMistakeCounts)
		.filter(([, cnt]) => cnt > 0)
		.sort((a, b) => b[1] - a[1])[0] || null;

	const weakCount = Object.keys(weakCharsMap || {}).length;
	const refWpm = avgWpm || (sessionTyped >= 10 ? wpm : 0) || bestWpm;
	const meta = getTypingLevelMeta(refWpm);
	const gapToNext = refWpm > 0 && meta.level < 5 ? Math.max(1, meta.nextTarget - refWpm) : 0;

	const insights = [];
	if (completedCount === 0 && refWpm === 0) {
		insights.push("尚无完整交卷成绩；打完当前文章会自动打卡记录，并立即生成速度、准确率与段位评估。");
	} else {
		if (avgAccuracy !== null && avgAccuracy < 92) {
			insights.push(`近期干净准确率为 ${avgAccuracy}%（回改或误打偏多），建议适度放慢 10% 求稳，减少回改后速度会自然上涨。`);
		} else if (avgAccuracy !== null && avgAccuracy >= 97) {
			insights.push(`近期准确率高达 ${avgAccuracy}%，指法稳定性出色，可尝试看着词组提示提前预读连打。`);
		}
		if (avgPhraseRatio !== null && avgPhraseRatio < 45) {
			insights.push(`近期整词连打覆盖约 ${avgPhraseRatio}%，建议多用四码整词直接上屏、少逐字拆解以明显压低码长。`);
		} else if (avgPhraseRatio !== null && avgPhraseRatio >= 65) {
			insights.push(`高频词连打覆盖达 ${avgPhraseRatio}%，整词节奏运用非常熟练。`);
		}
		if (refWpm > 0 && meta.level < 3) {
			insights.push(`当前综合均速 ${refWpm} 字/分，距离「Lv.3 · 熟练盲打（40 字/分）」还差 ${Math.max(1, 40 - refWpm)} 字/分，推荐先练「一二级简码高密度短文」。`);
		} else if (refWpm >= 40 && meta.level === 3) {
			insights.push(`当前综合均速 ${refWpm} 字/分，距离「Lv.4 · 高效高手（60 字/分）」还差 ${gapToNext} 字/分，建议攻克高频生疏字并多练「高频融合」篇目。`);
		} else if (refWpm >= 60) {
			insights.push(`已进入高水平盲打梯队（均速 ${refWpm} 字/分，历史最高 ${bestWpm} 字/分），可挑战长篇《冰灯》《早茶文化》及难拆字特训。`);
		}
	}
	if (weakCount >= 5 && topWeakSample.length) {
		insights.push(`累计收录 ${weakCount} 个薄弱字词（如 ${topWeakSample.join("、")}），可点击「生成生疏字词特训篇」集中扫盲。`);
	}
	if (weakestZoneEntry) {
		insights.push(`字根练习待巩固重点在「${ZONE_NAMES[weakestZoneEntry[0]]}」（错题 ${weakestZoneEntry[1]} 道）。`);
	}

	return {
		hasData: history.length > 0 || completedCount > 0 || refWpm > 0,
		tier: meta.level === 0 ? "待测水平（完成首篇即评定）" : meta.tier,
		level: meta.level,
		refWpm,
		avgWpm,
		bestWpm,
		nextTarget: meta.nextTarget,
		gapToNext,
		tierProgress: meta.progress,
		trendText,
		trendDir,
		avgAccuracy,
		avgCharLen,
		avgKeyRate,
		avgPhraseRatio,
		radAccuracy,
		radTotal,
		weakCount,
		completedCount,
		weakestZone: weakestZoneEntry ? Number(weakestZoneEntry[0]) : 0,
		weakestZoneName: weakestZoneEntry ? ZONE_NAMES[weakestZoneEntry[0]] : "",
		summaryLine: insights[0] || "保持每日练习与错题复盘，输入手感会越来越流畅。",
		insights,
	};
}

export function createStatsMethods(data) {
	let cachedSummaryKey = "";
	let cachedSummaryVal = null;

	return {
		getTypingLevelMeta,
		getTypingLevelTiers() {
			return TYPING_LEVEL_TIERS;
		},
		getLevelRefCards(activeLevel) {
			return buildLevelRefCards(activeLevel);
		},
		getLevelStatusLabel,

		getTopWeakTokens(limit = 20) {
			return Object.entries(this.weakCharsMap || {})
				.map(([token, info]) => ({
					token,
					count: info?.count || 0,
					code: token.length >= 2
						? getPhraseCode(data.charCodes, token)
						: getCharStandardCodes(data.charCodes, token).join("/"),
				}))
				.filter(x => x.count > 0)
				.sort((a, b) => b.count - a.count)
				.slice(0, limit);
		},

		getRecentHistory(limit = 14) {
			return [...(this.practiceHistory || [])].slice(0, limit).reverse();
		},

		getMaxHistoryWpm() {
			const list = this.getRecentHistory(14);
			return Math.max(40, ...list.map(x => x.wpm || 0));
		},

		getTotalCompletedCount() {
			return this.getTypingSkillSummary().completedCount;
		},

		getBestOverallWpm() {
			return this.getTypingSkillSummary().bestWpm;
		},

		getStreakDays() {
			return computeStreakDays(this.practiceHistory, this.completedMap);
		},

		getTypingSkillSummary() {
			const sig = [
				this.syncRevision,
				this.codesRevision,
				this.practiceHistory?.length || 0,
				this.radicalMistakes?.length || 0,
				this.sessionTyped >= 10 ? this.wpm : 0,
			].join("|");
			if (cachedSummaryVal && cachedSummaryKey === sig) {
				return cachedSummaryVal;
			}
			const topWeakSample = Object.entries(this.weakCharsMap || {})
				.filter(([, v]) => (v?.count || 0) > 0)
				.sort((a, b) => (b[1]?.count || 0) - (a[1]?.count || 0))
				.slice(0, 4)
				.map(([tok]) => tok);

			cachedSummaryKey = sig;
			cachedSummaryVal = computeTypingSkillSummary({
				practiceHistory: this.practiceHistory,
				completedMap: this.completedMap,
				weakCharsMap: this.weakCharsMap,
				radicalItemStats: this.radicalItemStats,
				radicalMistakes: this.radicalMistakes,
				sessionTyped: this.sessionTyped,
				wpm: this.wpm,
				topWeakSample,
			});
			return cachedSummaryVal;
		},

		getSessionAssessment() {
			const overall = this.getTypingSkillSummary();
			const rec = this.getCompletionRecord();
			const acc = this.getSessionAccuracy();
			const currWpm = this.wpm || 0;
			const meta = getTypingLevelMeta(currWpm || overall.refWpm);
			const isNewBest = currWpm > 0 && rec && currWpm >= (rec.bestWpm || 0) && (rec.count || 0) >= 1;

			const notes = [];
			if (currWpm > 0) {
				if (isNewBest && (rec?.count || 0) > 1) {
					notes.push(`🏆 刷新本篇最佳纪录（${currWpm} 字/分）！`);
				} else if (overall.avgWpm > 0 && currWpm >= overall.avgWpm + 3) {
					notes.push(`比近期均速快 +${currWpm - overall.avgWpm} 字/分`);
				} else if (overall.avgWpm > 0 && currWpm <= overall.avgWpm - 5) {
					notes.push(`略低于近期均速 ${overall.avgWpm} 字/分（或含难字适应）`);
				}
			}
			if (acc !== null) {
				if (acc >= 97) notes.push(`准确率 ${acc}% 极稳`);
				else if (acc < 90) notes.push(`准确率 ${acc}%，减少回改可再提速`);
			}
			if (this.sessionWeakList.length > 0) {
				notes.push(`收集了 ${this.sessionWeakList.length} 个生疏字词，建议趁热特训`);
			}
			return {
				tier: meta.level > 0 ? meta.tier : overall.tier,
				level: meta.level || overall.level,
				accuracy: acc,
				isNewBest,
				note: notes.join(" · ") || overall.summaryLine,
				overallLine: overall.avgWpm > 0
					? `当前综合水平：${overall.tier}（近 ${Math.min(5, (this.practiceHistory || []).filter(h => (h?.wpm || 0) > 0).length)} 篇均速 ${overall.avgWpm} 字/分，历史最高 ${overall.bestWpm} 字/分）`
					: `已进入「${meta.tier}」阶段，继续积累几篇后将自动生成近期趋势对比。`,
			};
		},
	};
}
