"use client";

/**
 * Fork addition: the interface-language provider.
 *
 * `setting` is what the user chose in Settings → General ("auto" follows the
 * browser); `language` is the resolved language actually shown. English is the
 * source language: nothing is translated until the French dictionary has been
 * loaded (a separate chunk, fetched only when French is in use).
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppLanguageSetting } from "@/src/core";
import { compileDictionary, languageFromBrowser, type CompiledDictionary } from "./translate";
import { domTranslator } from "./dom-translator";

export type Language = "en" | "fr";

interface LanguageContextValue {
	setting: AppLanguageSetting;
	language: Language;
	/** Applies the choice on screen right away; the caller saves it. */
	setSetting: (next: AppLanguageSetting) => void;
}

const LanguageContext = createContext<LanguageContextValue>({ setting: "auto", language: "en", setSetting: () => {} });
export const useLanguage = () => useContext(LanguageContext);

let frCompiled: Promise<CompiledDictionary> | null = null;
const loadFrench = () => (frCompiled ??= import("./fr").then(({ FR }) => compileDictionary(FR)));

export function LanguageProvider({ initialSetting, children }: { initialSetting: AppLanguageSetting; children: ReactNode }) {
	const [setting, setSetting] = useState<AppLanguageSetting>(initialSetting);
	// "auto" is resolved after mount so server and first client render agree.
	const [language, setLanguage] = useState<Language>(initialSetting === "fr" ? "fr" : "en");

	useEffect(() => {
		setLanguage(setting === "auto" ? languageFromBrowser(navigator.languages?.length ? navigator.languages : [navigator.language]) : setting);
	}, [setting]);

	useEffect(() => {
		document.documentElement.lang = language;
		if (language !== "fr") { domTranslator.stop(); return; }
		let cancelled = false;
		void loadFrench().then((dictionary) => {
			if (cancelled) return;
			const debug = window.localStorage.getItem("lh:i18n-debug") === "1";
			domTranslator.enableDebug(debug);
			if (debug) (window as unknown as { __lhI18nMissing?: () => string[] }).__lhI18nMissing = () => [...domTranslator.missing].sort();
			domTranslator.start(dictionary);
		});
		return () => { cancelled = true; };
	}, [language]);

	const value = useMemo(() => ({ setting, language, setSetting }), [setting, language]);
	return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
