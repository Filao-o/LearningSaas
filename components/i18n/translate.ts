/**
 * Fork addition: the pure half of the on-screen translation layer.
 *
 * The app's texts stay in English in the source; a dictionary maps the exact
 * English text shown on screen to its translation. Lookups ignore the text's
 * outer and repeated whitespace, and keep the original leading/trailing
 * spaces so React's spacing between inline nodes is preserved.
 */

export type Pattern = readonly [RegExp, (match: RegExpExecArray) => string];

export interface Dictionary {
	/** Exact normalized English text → translation. */
	readonly exact: Readonly<Record<string, string>>;
	/** Texts with variables: `{0}`, `{1}`… stand for the variable parts. */
	readonly templates: readonly (readonly [string, string])[];
}

export interface CompiledDictionary {
	readonly exact: Readonly<Record<string, string>>;
	readonly patterns: readonly Pattern[];
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Collapse whitespace runs and trim; the form dictionary keys use. */
export const normalizeText = (text: string): string => text.replace(/\s+/g, " ").trim();

/** `Delete {0} sessions?` + `Supprimer {0} sessions ?` → a regex and its replacer. */
export function compileTemplate(en: string, fr: string): Pattern {
	const parts = normalizeText(en).split(/(\{\d+\})/);
	let source = "^";
	for (const part of parts) {
		const slot = /^\{(\d+)\}$/.exec(part);
		source += slot ? "(.+?)" : escapeRegExp(part);
	}
	source += "$";
	const slotOrder = [...normalizeText(en).matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1]));
	return [new RegExp(source), (match) => fr.replace(/\{(\d+)\}/g, (_, n: string) => {
		const at = slotOrder.indexOf(Number(n));
		return at >= 0 ? (match[at + 1] ?? "") : "";
	})];
}

/** Templates with more fixed text win over shorter ones ("Version {0}" must not shadow "Version {0} · {1} model aliases"). */
const fixedLength = (en: string) => normalizeText(en).replace(/\{\d+\}/g, "").length;

export function compileDictionary(dictionary: Dictionary): CompiledDictionary {
	const ordered = [...dictionary.templates].sort((a, b) => fixedLength(b[0]) - fixedLength(a[0]));
	return { exact: dictionary.exact, patterns: ordered.map(([en, fr]) => compileTemplate(en, fr)) };
}

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

/** The translation of `text`, or null when the dictionary has none. */
export function translateText(text: string, dictionary: CompiledDictionary): string | null {
	const core = normalizeText(text);
	if (core.length < 2 || !/[A-Za-z]/.test(core)) return null;
	let translated: string | null = null;
	if (hasOwn(dictionary.exact, core)) translated = dictionary.exact[core]!;
	else {
		for (const [pattern, replace] of dictionary.patterns) {
			const match = pattern.exec(core);
			if (match) { translated = replace(match); break; }
		}
	}
	if (translated === null) return null;
	const lead = /^\s*/.exec(text)![0];
	const trail = /\s*$/.exec(text)![0];
	return lead + translated + trail;
}

/** The language a browser asks for, reduced to what the app supports. */
export function languageFromBrowser(languages: readonly string[] | undefined | null): "en" | "fr" {
	const first = (languages ?? [])[0] ?? "en";
	return first.toLowerCase().startsWith("fr") ? "fr" : "en";
}

/** Same rule for a server-side Accept-Language header (first listed tag wins). */
export function languageFromAcceptLanguage(header: string | null | undefined): "en" | "fr" {
	const first = (header ?? "").split(",")[0]?.trim() ?? "";
	return languageFromBrowser(first ? [first] : []);
}
