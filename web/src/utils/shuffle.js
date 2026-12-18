/** Pure random and date/time formatting helpers. */

/** Return a uniformly shuffled shallow copy via Fisher-Yates. */
export function shuffleArray(list) {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

export function formatDuration(sec) {
	if (!sec || sec <= 0) return "--";
	const m = Math.floor(sec / 60);
	const s = sec % 60;
	return m > 0 ? `${m}分${s}秒` : `${s}秒`;
}

export function formatDateKey(dateObj) {
	const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}-${m}-${day}`;
}
