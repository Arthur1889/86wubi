/** Pure punctuation mapping for builtin direct 86 Wubi input mode. */

import { DIRECT_PUNCT_MAP } from "../constants.js";

export function mapDirectPunctuation(key, targetCh) {
	if (key === `"` && (targetCh === "“" || targetCh === "”")) return targetCh;
	if (key === `'` && (targetCh === "‘" || targetCh === "’")) return targetCh;
	if (DIRECT_PUNCT_MAP[key] && targetCh !== key) return DIRECT_PUNCT_MAP[key];
	return key;
}
