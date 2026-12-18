/** Sharded static dataset loader (`data/core.json` + lazy `data/codes.json`). */

const EMPTY_CORE = {
	articles: [],
	keys: [],
	highFreqGroups: [],
	fusionSentences: [],
	cachedChars: "",
};

export async function loadCoreData() {
	try {
		const resp = await fetch("./data/core.json", { cache: "no-cache" });
		if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
		const parsed = await resp.json();
		return { ...EMPTY_CORE, ...parsed };
	} catch (err) {
		console.error("Failed to load core.json:", err);
		return { ...EMPTY_CORE };
	}
}

export async function loadCharCodes() {
	try {
		const resp = await fetch("./data/codes.json");
		if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
		const parsed = await resp.json();
		return parsed && typeof parsed.charCodes === "object" ? parsed.charCodes : {};
	} catch (err) {
		console.error("Failed to load codes.json:", err);
		return {};
	}
}
