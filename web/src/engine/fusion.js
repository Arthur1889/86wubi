/** Pure high-frequency fusion article & brief-code drill generators. */

import { shuffleArray } from "../utils/shuffle.js";

export function buildWeavingSentence(batch, idx) {
	const [w1, w2, w3] = batch;
	if (batch.length >= 3) {
		const frames = [
			`在日常练习与实际应用中，我们要先理解「${w1}」的拆字编码，再结合「${w2}」和「${w3}」反复巩固输入节奏。`,
			`当需要快速处理「${w1}」相关内容时，把「${w2}」与「${w3}」直接看清打准，能够有效减少卡顿次数。`,
			`今天重点围绕「${w1}」、「${w2}」和「${w3}」开展文章融合训练，做到眼中有词、手下出码、流畅自然。`,
		];
		return frames[idx % frames.length];
	}
	if (batch.length === 2) {
		const frames = [
			`只要把「${w1}」与「${w2}」的五笔编码记牢，遇到这类高频出现的内容就能直接顺利上屏。`,
			`在实际写作与工作场景中，「${w1}」和「${w2}」出现频率很高，值得专门放在段落里多加巩固。`,
		];
		return frames[idx % frames.length];
	}
	return `针对重点字词「${w1}」，建议结合上下文反复敲击巩固，强化手型记忆与输入连贯性。`;
}

export function pickFusionParagraphs(fusionSentences, allTargets, customList, charBudget) {
	const targetSet = new Set(allTargets);
	const customSet = new Set(customList);
	const remaining = new Set(allTargets);
	const candidates = (fusionSentences || []).map((s, i) => ({ s, i, r: Math.random() }));
	const chosen = [];
	let totalLen = 0;

	while (candidates.length > 0 && totalLen < charBudget) {
		let bestIdx = -1;
		let bestScore = -1;
		for (let idx = 0; idx < candidates.length; idx++) {
			const sent = candidates[idx].s;
			let score = 0;
			for (const w of remaining) {
				if (sent.includes(w)) {
					score += customSet.has(w) ? 5 : 1;
				}
			}
			if (score === 0) {
				for (const w of targetSet) {
					if (sent.includes(w)) score += 0.15;
				}
			}
			score += candidates[idx].r * 0.35;
			if (score > bestScore) {
				bestScore = score;
				bestIdx = idx;
			}
		}
		if (bestIdx < 0 || bestScore <= 0.35) break;
		const picked = candidates.splice(bestIdx, 1)[0].s;
		chosen.push(picked);
		totalLen += picked.length;
		for (const w of Array.from(remaining)) {
			if (picked.includes(w)) remaining.delete(w);
		}
	}

	const uncoveredCustom = customList.filter(w => !chosen.some(s => s.includes(w)));
	for (let i = 0; i < uncoveredCustom.length; i += 3) {
		chosen.push(buildWeavingSentence(uncoveredCustom.slice(i, i + 3), i));
	}

	if (chosen.length === 0 && allTargets.length > 0) {
		const shuffled = shuffleArray(allTargets).slice(0, 18);
		for (let i = 0; i < shuffled.length; i += 3) {
			chosen.push(buildWeavingSentence(shuffled.slice(i, i + 3), i));
		}
	}

	const paragraphs = [];
	for (let i = 0; i < chosen.length; i += 3) {
		paragraphs.push(chosen.slice(i, i + 3).join(""));
	}
	return paragraphs;
}

export function buildFusionArticleContent({
	fusionMode,
	baseArticle,
	fusionSentences,
	allTargets,
	customList,
	targetLength,
}) {
	if (fusionMode === "interleave" && baseArticle) {
		const rawParas = (baseArticle.text || "").split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
		const insertCount = Math.max(1, Math.min(rawParas.length, 4));
		const fusionParas = pickFusionParagraphs(fusionSentences, allTargets, customList, insertCount * 130);
		const merged = [];
		let fIdx = 0;
		for (let i = 0; i < rawParas.length; i++) {
			merged.push(rawParas[i]);
			if (fIdx < fusionParas.length && (i === 0 || i % 2 === 1)) {
				merged.push(`【高频词融合强化】${fusionParas[fIdx]}`);
				fIdx += 1;
			}
		}
		while (fIdx < fusionParas.length) {
			merged.push(`【高频词融合强化】${fusionParas[fIdx]}`);
			fIdx += 1;
		}
		return {
			title: `高频融合 · ${baseArticle.title}`,
			body: merged.join("\n\n"),
		};
	}

	const budget = Math.max(200, Math.min(900, Number(targetLength) || 420));
	const paras = pickFusionParagraphs(fusionSentences, allTargets, customList, budget);
	const title = customList.length
		? `高频词定制融合（${customList.slice(0, 3).join("·")}${customList.length > 3 ? "等" : ""}）`
		: `高频词汇随机融合练习（${paras.join("").length} 字）`;
	return {
		title,
		body: `${title}\n\n${paras.join("\n\n")}`,
	};
}

export function buildBriefDrillArticle({ level, label, chars }) {
	const orderedGroups = [];
	for (let i = 0; i < chars.length; i += 5) {
		orderedGroups.push(chars.slice(i, i + 5).join(""));
	}
	const targetChars = level === 1 ? 150 : Math.min(260, Math.max(120, chars.length * 2));
	const randPool = [];
	while (randPool.length < targetChars) {
		randPool.push(...shuffleArray(chars));
	}
	const trimmed = randPool.slice(0, targetChars);
	const drillSentences = [];
	for (let i = 0; i < trimmed.length; i += 5) {
		const seg = trimmed.slice(i, i + 5).join("");
		drillSentences.push(seg + ((i / 5) % 4 === 3 ? "。" : "，"));
	}
	const bodyText = `简码强化 · ${label}\n\n${orderedGroups.join("，")}。\n\n${drillSentences.join("").replace(/，$/, "。")}`;
	return {
		id: level === 1 ? "custom_brief_l1" : "custom_brief_l2",
		title: `简码特训 · ${label}`,
		category: "简码特训",
		text: bodyText,
	};
}
