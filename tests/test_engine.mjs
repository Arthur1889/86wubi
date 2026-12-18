import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
	buildCharRankMap,
	buildDirectEngineIndex,
	formatCharCodeHint,
	getCharStandardCodes,
	getPhraseCode,
	queryDirectCandidates,
} from "../web/src/engine/codec.js";
import { mapDirectPunctuation } from "../web/src/engine/direct-input.js";
import {
	buildBriefDrillArticle,
	buildFusionArticleContent,
	pickFusionParagraphs,
} from "../web/src/engine/fusion.js";
import {
	analyzeTextPhrases,
	buildArticleSegments,
	buildHfIndex,
} from "../web/src/engine/phrase-analyzer.js";
import { computeLookupResults } from "../web/src/features/lookup.js";
import {
	buildLevelRefCards,
	computeStreakDays,
	computeTypingSkillSummary,
	getLevelStatusLabel,
	getTypingLevelMeta,
	TYPING_LEVEL_TIERS,
} from "../web/src/features/stats.js";
import { mergeSyncPayloadIntoState } from "../web/src/store/sync.js";
import { shuffleArray } from "../web/src/utils/shuffle.js";
import { parseCustomWordList } from "../web/src/utils/text.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const core = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "web/data/core.json"), "utf8"));
const codesJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "web/data/codes.json"), "utf8"));
const charCodes = codesJson.charCodes;
const keyMap = Object.fromEntries(core.keys.map(k => [k.key, k]));
const cachedSet = new Set(core.cachedChars);

test("codec: Wubi86 phrase codes (2-char, 3-char, 4+-char) and z-filter", () => {
	assert.deepEqual(getCharStandardCodes(charCodes, "一"), ["g", "ggl", "ggll"]);
	assert.deepEqual(getCharStandardCodes(charCodes, "王"), ["ggg", "gggg"]);
	assert.equal(getPhraseCode(charCodes, "人民"), "wwna");
	assert.equal(getPhraseCode(charCodes, "计算机"), "ytsm");
	assert.equal(getPhraseCode(charCodes, "人工智能"), "watc");
	assert.equal(getPhraseCode(charCodes, "一"), "");
});

test("codec: direct engine index supports exact match and z wildcard", () => {
	const rankMap = buildCharRankMap(core.articles);
	const { hfWordSet } = buildHfIndex(core.highFreqGroups, "人民");
	const { directCodeMap, charCollisionMap } = buildDirectEngineIndex(charCodes, hfWordSet, rankMap);

	const exact = queryDirectCandidates(directCodeMap, "wwna");
	assert.ok(exact.some(c => c.text === "人民"));

	const builtinPhrase = queryDirectCandidates(directCodeMap, getPhraseCode(charCodes, "我们"));
	assert.ok(builtinPhrase.some(c => c.text === "我们"));

	const wild = queryDirectCandidates(directCodeMap, "wzn");
	assert.ok(wild.length > 0);
	assert.ok(wild.every(c => /^w[a-y]n$/.test(c.matchedCode)));

	assert.equal(formatCharCodeHint(charCodes, keyMap, charCollisionMap, "一", false), "正在加载码表...");
	assert.match(formatCharCodeHint(charCodes, keyMap, charCollisionMap, "一", true), /简码 g/);
});

test("phrase-analyzer: longest match and exact segment reconstruction across all progress offsets", () => {
	const groups = [
		{ id: "g1", name: "词库1", words: ["人工", "人工智能", "五笔"] },
	];
	const { hfWordSet, hfGroupMap, hfMaxLen } = buildHfIndex(groups, "");
	const text = "学习人工智能与五笔输入。";
	const res = analyzeTextPhrases(text, hfWordSet, hfGroupMap, hfMaxLen, charCodes);

	assert.equal(res.articlePhraseStats.totalOccurrences, 2);
	assert.ok(res.articlePhraseStats.uniquePhrases.some(p => p.word === "人工智能"));
	assert.ok(!res.articlePhraseStats.uniquePhrases.some(p => p.word === "人工"));

	for (let p = 0; p <= text.length; p++) {
		const doneStr = buildArticleSegments(res.articleTokens, res.charPhraseMap, p, text.length, true, true)
			.map(s => s.text)
			.join("");
		const currStr = p < text.length ? text[p] : "";
		const todoStr = buildArticleSegments(res.articleTokens, res.charPhraseMap, p, text.length, true, false)
			.map(s => s.text)
			.join("");
		assert.equal(doneStr + currStr + todoStr, text, `mismatch at progress=${p}`);
	}
});

test("fusion & direct-input helpers produce non-empty well-formed outputs", () => {
	const paras = pickFusionParagraphs(core.fusionSentences, ["因为", "所以", "特殊生词"], ["特殊生词"], 280);
	assert.ok(paras.length >= 1);
	assert.ok(paras.join("").includes("特殊生词"));

	const interleaved = buildFusionArticleContent({
		fusionMode: "interleave",
		baseArticle: core.articles.find(a => a.id === "chun"),
		fusionSentences: core.fusionSentences,
		allTargets: ["我们", "工作"],
		customList: [],
		targetLength: 420,
	});
	assert.match(interleaved.title, /^高频融合 · 春/);
	assert.ok(interleaved.body.includes("【高频词融合强化】"));

	const drill = buildBriefDrillArticle({ level: 1, label: "一级简码", chars: ["一", "地", "在", "要", "工"] });
	assert.equal(drill.id, "custom_brief_l1");
	assert.ok(drill.text.includes("一地在要工"));

	assert.equal(mapDirectPunctuation(",", "，"), "，");
	assert.equal(mapDirectPunctuation(",", ","), ",");
	assert.equal(mapDirectPunctuation('"', "“"), "“");
	assert.deepEqual(parseCustomWordList("因为, 所以，我们的; a"), ["因为", "所以", "我们的"]);
	assert.equal(shuffleArray([1, 2, 3, 4]).length, 4);
});

test("stats: skill level tiers, streak days, and summary computation", () => {
	assert.equal(TYPING_LEVEL_TIERS.length, 5);
	assert.equal(getTypingLevelMeta(0).level, 0);
	assert.equal(getTypingLevelMeta(1).level, 1);
	assert.equal(getTypingLevelMeta(19).level, 1);
	assert.equal(getTypingLevelMeta(20).level, 2);
	assert.equal(getTypingLevelMeta(39).level, 2);
	assert.equal(getTypingLevelMeta(40).level, 3);
	assert.equal(getTypingLevelMeta(59).level, 3);
	assert.equal(getTypingLevelMeta(60).level, 4);
	assert.equal(getTypingLevelMeta(84).level, 4);
	assert.equal(getTypingLevelMeta(85).level, 5);

	assert.equal(getLevelStatusLabel(1, 0), "起步档");
	assert.equal(getLevelStatusLabel(2, 0), "待冲击");
	const lv3Cards = buildLevelRefCards(3);
	assert.deepEqual(
		lv3Cards.map(c => [c.level, c.statusLabel, c.stateClass]),
		[
			[1, "已达标", "passed"],
			[2, "已达标", "passed"],
			[3, "当前段位", "current"],
			[4, "下一目标", "next"],
			[5, "待解锁", ""],
		],
	);

	const now = new Date("2026-12-18T10:00:00");
	const day1 = new Date("2026-12-17T09:00:00").getTime();
	const day2 = new Date("2026-12-16T09:00:00").getTime();
	assert.equal(computeStreakDays([{ ts: day1 }, { ts: day2 }], {}, now), 2);

	const summary = computeTypingSkillSummary({
		practiceHistory: [
			{ ts: day1, wpm: 58, accuracy: 96, phraseRatio: 60, charLen: 2.3, keyRate: 3.1 },
			{ ts: day1 - 1000, wpm: 54, accuracy: 95, phraseRatio: 58, charLen: 2.3, keyRate: 3.0 },
			{ ts: day1 - 2000, wpm: 56, accuracy: 96, phraseRatio: 60, charLen: 2.3, keyRate: 3.0 },
			{ ts: day1 - 3000, wpm: 55, accuracy: 95, phraseRatio: 58, charLen: 2.4, keyRate: 2.9 },
			{ ts: day2, wpm: 52, accuracy: 94, phraseRatio: 54, charLen: 2.4, keyRate: 2.8 },
			{ ts: day2 - 1000, wpm: 42, accuracy: 92, phraseRatio: 48, charLen: 2.6, keyRate: 2.5 },
			{ ts: day2 - 2000, wpm: 40, accuracy: 91, phraseRatio: 46, charLen: 2.7, keyRate: 2.4 },
		],
		completedMap: { bingdeng: { count: 2, bestWpm: 58 } },
		weakCharsMap: { 凸: { count: 2 } },
		radicalItemStats: { rad_g_王: { correct: 9, wrong: 1 } },
		radicalMistakes: [{ uid: "rad_g_王", zone: 1 }],
		sessionTyped: 0,
		wpm: 0,
		topWeakSample: ["凸"],
	});
	assert.equal(summary.level, 3);
	assert.equal(summary.avgWpm, 55);
	assert.equal(summary.radAccuracy, 90);
	assert.equal(summary.weakestZone, 1);
	assert.match(summary.trendText, /↑ 近期提速/);
});

test("lookup: resolves radical aliases, chars, phrase codes, and z-wildcard reverse codes", () => {
	const rankMap = buildCharRankMap(core.articles);
	const { hfWordSet } = buildHfIndex(core.highFreqGroups, "");
	const { directCodeMap, charCollisionMap } = buildDirectEngineIndex(charCodes, hfWordSet, rankMap);

	const byAlias = computeLookupResults({
		query: "三点水",
		keys: core.keys,
		keyMap,
		charCodes,
		cachedSet,
		directCodeMap,
		charCollisionMap,
	});
	assert.ok(byAlias.matchedKeys.some(k => k.key === "i"));

	const byPhrase = computeLookupResults({
		query: "五笔",
		keys: core.keys,
		keyMap,
		charCodes,
		cachedSet,
		directCodeMap,
		charCollisionMap,
	});
	assert.equal(byPhrase.matchedChars.length, 2);
	assert.equal(byPhrase.matchedPhrase?.word, "五笔");
	assert.equal(byPhrase.matchedPhrase?.code, "ggtt");

	const byWildcard = computeLookupResults({
		query: "trzt",
		keys: core.keys,
		keyMap,
		charCodes,
		cachedSet,
		directCodeMap,
		charCollisionMap,
	});
	assert.ok(byWildcard.matchedByCode.length > 0);
});

test("sync: preserves completion accuracy and prevents stale resurrection of dismissed weak/radical items", () => {
	const tBase = Date.parse("2026-12-17T10:00:00.000Z");
	const localApp = {
		stateUpdatedAt: tBase,
		customArticles: [],
		progressMap: { bingdeng: 10 },
		completedMap: {
			bingdeng: {
				count: 1,
				bestWpm: 50,
				lastWpm: 50,
				lastAccuracy: 95,
				bestAccuracy: 95,
				lastDurationSec: 40,
				lastAt: "2026-12-17T10:00:00.000Z",
			},
		},
		weakCharsMap: {},
		weakDismissedMap: { 凸: tBase },
		practiceHistory: [],
		fusionCustomWords: "",
		radicalMistakes: [],
		radicalItemStats: { rad_g_王: { correct: 1, wrong: 0 } },
		radicalUpdatedAt: tBase,
		darkMode: false,
		fontSize: "md",
		inputMode: "ime",
		inputDockMode: "top",
		showArticleKb: false,
	};

	const remoteOlder = {
		updatedAt: tBase - 600_000,
		completedMap: {
			bingdeng: {
				count: 2,
				bestWpm: 48,
				lastWpm: 48,
				lastAccuracy: 98,
				bestAccuracy: 98,
				lastDurationSec: 45,
				lastAt: "2026-12-17T09:00:00.000Z",
			},
		},
		weakCharsMap: {
			凸: { count: 3, lastAt: "2026-12-17T08:00:00.000Z" },
			凹: { count: 1, lastAt: "2026-12-17T08:00:00.000Z" },
		},
		radicalMistakes: [{ uid: "rad_g_王", key: "g" }],
		radicalItemStats: { rad_g_王: { correct: 3, wrong: 2 } },
		radicalUpdatedAt: tBase - 3_600_000,
	};

	mergeSyncPayloadIntoState(localApp, remoteOlder, { persist: false });

	assert.equal(localApp.completedMap.bingdeng.count, 2);
	assert.equal(localApp.completedMap.bingdeng.lastAccuracy, 95);
	assert.equal(localApp.completedMap.bingdeng.bestAccuracy, 98);
	// Dismissed token stays dismissed against older remote
	assert.equal(localApp.weakCharsMap["凸"], undefined);
	assert.equal(localApp.weakCharsMap["凹"]?.count, 1);
	// Cleared radical mistakes stay cleared against older radicalUpdatedAt
	assert.equal(localApp.radicalMistakes.length, 0);

	// Newer remote clearing radical mistakes + itemStats should clear both cleanly
	const localDirty = {
		...localApp,
		radicalMistakes: [{ uid: "rad_g_王", key: "g" }],
		radicalItemStats: { rad_g_王: { correct: 2, wrong: 1 } },
		radicalUpdatedAt: tBase,
	};
	mergeSyncPayloadIntoState(
		localDirty,
		{ updatedAt: tBase + 1000, radicalUpdatedAt: tBase + 1000, radicalMistakes: [], radicalItemStats: {} },
		{ persist: false },
	);
	assert.equal(localDirty.radicalMistakes.length, 0);
	assert.deepEqual(localDirty.radicalItemStats, {});
});
