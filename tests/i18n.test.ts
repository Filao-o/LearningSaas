import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { compileDictionary, compileTemplate, languageFromAcceptLanguage, languageFromBrowser, normalizeText, translateText } from "../components/i18n/translate.ts";
import { DomTranslator } from "../components/i18n/dom-translator.ts";
import { FR } from "../components/i18n/fr.ts";
import { responseLanguageInstruction } from "../src/agent/teacher-agent.ts";

const dict = compileDictionary({
	exact: { "Cancel": "Annuler", "Search sessions": "Rechercher des sessions", "Search…": "Rechercher…", "No sessions yet.": "Aucune session pour l'instant.", "constructor": "ne doit pas servir" },
	templates: [["Delete {0} sessions?", "Supprimer {0} sessions ?"], ["{0} of {1} done", "{0} sur {1} terminé(s)"], ["Version {0}", "Version {0}"]],
});

test("exact lookup ignores outer and repeated whitespace and keeps the original spacing", () => {
	assert.equal(translateText("Cancel", dict), "Annuler");
	assert.equal(translateText("  Cancel\n", dict), "  Annuler\n");
	assert.equal(translateText("Search   sessions", dict), "Rechercher des sessions");
	assert.equal(normalizeText(" a \n b\t c "), "a b c");
});

test("unknown, empty and non-text strings are left alone", () => {
	for (const text of ["", " ", "12", "…", "Totally unknown text", "Cancelled"]) assert.equal(translateText(text, dict), null, text);
});

test("inherited object keys never count as dictionary hits", () => {
	assert.equal(translateText("toString", dict), null);
	assert.equal(translateText("__proto__", dict), null);
	assert.equal(translateText("hasOwnProperty", dict), null);
});

test("templates fill their variables in any order", () => {
	assert.equal(translateText("Delete 3 sessions?", dict), "Supprimer 3 sessions ?");
	assert.equal(translateText("2 of 5 done", dict), "2 sur 5 terminé(s)");
	assert.equal(translateText("Version 0.9.1", dict), "Version 0.9.1");
	const [pattern, replace] = compileTemplate("{1} then {0}", "{0} puis {1}");
	assert.equal(replace(pattern.exec("a then b")!), "b puis a");
	assert.equal(translateText("Delete ? sessions?", dict), "Supprimer ? sessions ?");
});

test("the most specific template wins, whatever the order they are listed in", () => {
	const d = compileDictionary({ exact: {}, templates: [["Version {0}", "Version {0}"], ["Version {0} · {1} model aliases", "Version {0} · {1} alias de modèles"], ["Version {0} available", "Version {0} disponible"]] });
	assert.equal(translateText("Version 2.1.347 · 4 model aliases", d), "Version 2.1.347 · 4 alias de modèles");
	assert.equal(translateText("Version 1.2 available", d), "Version 1.2 disponible");
	assert.equal(translateText("Version 3", d), "Version 3");
});

test("regex characters in template text are matched literally", () => {
	const d = compileDictionary({ exact: {}, templates: [["Cost (est.) {0}$", "Coût (est.) {0} $"]] });
	assert.equal(translateText("Cost (est.) 12$", d), "Coût (est.) 12 $");
	assert.equal(translateText("Cost (estX) 12$", d), null);
});

test("language detection from browser lists and Accept-Language", () => {
	assert.equal(languageFromBrowser(["fr-FR", "en"]), "fr");
	assert.equal(languageFromBrowser(["en-US", "fr"]), "en");
	assert.equal(languageFromBrowser([]), "en");
	assert.equal(languageFromBrowser(undefined), "en");
	assert.equal(languageFromAcceptLanguage("fr-CH, fr;q=0.9, en;q=0.8"), "fr");
	assert.equal(languageFromAcceptLanguage("en-US,en;q=0.9,fr;q=0.8"), "en");
	assert.equal(languageFromAcceptLanguage(null), "en");
});

function page(html: string) {
	const { document } = parseHTML(`<!doctype html><html><head><title>Cancel</title></head><body>${html}</body></html>`);
	return document as unknown as Document;
}

test("DOM: translates text, attributes and the title; stop() restores the English", () => {
	const doc = page(`<button title="Cancel" aria-label="Cancel">Cancel</button><p>  Search sessions </p><input placeholder="Search…"><img alt="Cancel" src="x.png">`);
	const t = new DomTranslator();
	t.start(dict, doc);
	assert.equal(doc.querySelector("button")!.textContent, "Annuler");
	assert.equal(doc.querySelector("button")!.getAttribute("title"), "Annuler");
	assert.equal(doc.querySelector("button")!.getAttribute("aria-label"), "Annuler");
	assert.equal(doc.querySelector("p")!.textContent, "  Rechercher des sessions ");
	assert.equal(doc.querySelector("input")!.getAttribute("placeholder"), "Rechercher…");
	assert.equal(doc.querySelector("img")!.getAttribute("alt"), "Annuler");
	assert.equal(doc.title, "Annuler");
	t.stop(doc);
	assert.equal(doc.querySelector("button")!.textContent, "Cancel");
	assert.equal(doc.querySelector("button")!.getAttribute("title"), "Cancel");
	assert.equal(doc.querySelector("p")!.textContent, "  Search sessions ");
	assert.equal(doc.querySelector("input")!.getAttribute("placeholder"), "Search…");
	assert.equal(doc.title, "Cancel");
});

test("DOM: lesson text, code, fields and drawings are never rewritten", () => {
	const doc = page([
		`<div class="lh-no-translate">Cancel</div>`,
		`<span translate="no">Cancel</span>`,
		`<div data-lh-no-translate="">Cancel</div>`,
		`<pre>Cancel</pre><code>Cancel</code><kbd>Cancel</kbd>`,
		`<textarea>Cancel</textarea>`,
		`<div contenteditable="true">Cancel</div>`,
		`<svg><text>Cancel</text></svg>`,
		`<script>Cancel</script><style>Cancel</style>`,
		`<div class="lh-no-translate"><button title="Cancel">Cancel</button></div>`,
		`<b id="ok">Cancel</b>`,
	].join(""));
	new DomTranslator().start(dict, doc);
	const texts = [...doc.body.querySelectorAll("*")].filter((el) => el.id !== "ok").map((el) => el.textContent);
	assert.ok(!texts.some((x) => x === "Annuler"), "no protected element may be translated");
	assert.equal(doc.getElementById("ok")!.textContent, "Annuler");
	assert.equal(doc.querySelector(".lh-no-translate button")!.getAttribute("title"), "Cancel");
});

test("DOM: nodes added later are translated by scan, and our own writes are not translated twice", () => {
	const doc = page(`<p id="a">Cancel</p>`);
	const t = new DomTranslator();
	t.start(dict, doc);
	const added = doc.createElement("div");
	added.innerHTML = `<span>No sessions yet.</span><em>Delete 4 sessions?</em>`;
	doc.body.appendChild(added);
	t.scan(added);
	assert.equal(added.querySelector("span")!.textContent, "Aucune session pour l'instant.");
	assert.equal(added.querySelector("em")!.textContent, "Supprimer 4 sessions ?");
	t.scan(doc.body); // already French: nothing changes
	assert.equal(doc.getElementById("a")!.textContent, "Annuler");
	t.stop(doc);
	assert.equal(added.querySelector("span")!.textContent, "No sessions yet.");
});

test("DOM: fields keep their typed text but their hint attributes are translated", () => {
	const doc = page(`<textarea placeholder="Search…" title="Cancel">Cancel</textarea><input placeholder="Search…" value="Cancel"><div contenteditable="true" aria-label="Cancel">Cancel</div>`);
	new DomTranslator().start(dict, doc);
	const area = doc.querySelector("textarea")!;
	assert.equal(area.getAttribute("placeholder"), "Rechercher…");
	assert.equal(area.getAttribute("title"), "Annuler");
	assert.equal(area.textContent, "Cancel");
	assert.equal(doc.querySelector("input")!.getAttribute("placeholder"), "Rechercher…");
	assert.equal(doc.querySelector("input")!.getAttribute("value"), "Cancel");
	assert.equal(doc.querySelector("[contenteditable]")!.getAttribute("aria-label"), "Annuler");
	assert.equal(doc.querySelector("[contenteditable]")!.textContent, "Cancel");
});

test("DOM: content added inside protected text is left alone", () => {
	const doc = page(`<div class="lh-no-translate" id="lesson"></div><div id="ui"></div>`);
	const t = new DomTranslator();
	t.start(dict, doc);
	for (const id of ["lesson", "ui"]) {
		const p = doc.createElement("p"); p.textContent = "Cancel"; doc.getElementById(id)!.appendChild(p); t.scan(p);
	}
	assert.equal(doc.querySelector("#lesson p")!.textContent, "Cancel");
	assert.equal(doc.querySelector("#ui p")!.textContent, "Annuler");
});

test("DOM: restoring leaves text React has since changed alone", () => {
	const doc = page(`<p id="a">Cancel</p>`);
	const t = new DomTranslator();
	t.start(dict, doc);
	doc.getElementById("a")!.firstChild!.nodeValue = "Something new";
	t.stop(doc);
	assert.equal(doc.getElementById("a")!.textContent, "Something new");
});

test("debug mode lists the visible texts that have no translation", () => {
	const doc = page(`<p>Cancel</p><p>Brand new label</p><p>OK</p>`);
	const t = new DomTranslator();
	t.enableDebug(true);
	t.start(dict, doc);
	assert.deepEqual([...t.missing], ["Brand new label"]);
});

test("the teacher is told to reply in French, keeping code and tool arguments untouched", () => {
	const text = responseLanguageInstruction("fr");
	assert.match(text, /French/);
	assert.match(text, /explanations, questions, answer options, hints/);
	assert.match(text, /Keep code, identifiers, formulas, tool names and tool arguments exactly as they are/);
	assert.match(text, /another language, follow theirs/);
});

test("the shipped French dictionary is well formed", () => {
	const compiled = compileDictionary(FR);
	for (const [en, fr] of Object.entries(FR.exact)) {
		assert.equal(en, normalizeText(en), `key not normalized: ${JSON.stringify(en)}`);
		assert.ok(fr.trim().length > 0, `empty translation for ${en}`);
		assert.equal(fr, fr.trim(), `translation has outer spaces: ${JSON.stringify(fr)}`);
	}
	for (const [en, fr] of FR.templates) {
		const slots = (s: string) => [...s.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort().join(",");
		assert.equal(slots(en), slots(fr), `template slots differ: ${en}`);
	}
	assert.equal(compiled.patterns.length, FR.templates.length);
});
