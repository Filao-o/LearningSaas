/**
 * Fork addition: applies a dictionary to what is on screen, and keeps doing so
 * as React updates the page. Original English is remembered per node so the
 * language can be switched back without a reload.
 *
 * Skipped on purpose: code, scripts, form fields' typed text, SVG drawings,
 * anything marked translate="no" or data-lh-no-translate (lesson text written
 * by the teacher or the learner must never be rewritten).
 */
import { translateText, type CompiledDictionary } from "./translate";

/** Elements whose inside text must stay as written (their own attributes may still be translated). */
const OPAQUE_CONTENT_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "KBD", "SAMP", "TEXTAREA", "svg", "SVG", "CANVAS", "TEMPLATE"]);
/** Elements with nothing translatable at all, attributes included. */
const INERT_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "svg", "SVG", "TEMPLATE"]);
export const TRANSLATED_ATTRIBUTES = ["placeholder", "title", "aria-label", "aria-description", "alt", "aria-placeholder", "data-placeholder"] as const;
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

type Rec = { en: string; fr: string };

/** Explicitly protected: lesson text, user text, anything marked by the app. */
function isMarked(el: Element): boolean {
	return el.getAttribute("translate") === "no" || el.hasAttribute("data-lh-no-translate") || el.classList.contains("lh-no-translate");
}

/** The element's inside text must stay as written. */
function hidesContent(el: Element): boolean {
	if (OPAQUE_CONTENT_TAGS.has(el.tagName)) return true;
	const editable = el.getAttribute("contenteditable");
	return editable !== null && editable !== "false";
}

/** True when text (or, with `attribute`, an attribute of the element itself) under this node must not be translated. */
function insideSkipped(node: Node, attribute = false): boolean {
	const own = node.nodeType === ELEMENT_NODE ? (node as Element) : null;
	for (let el: Node | null = own ?? node.parentNode; el && el.nodeType === ELEMENT_NODE; el = el.parentNode) {
		const element = el as Element;
		if (isMarked(element)) return true;
		if (element === own && attribute) { if (INERT_TAGS.has(element.tagName)) return true; continue; }
		if (hidesContent(element)) return true;
	}
	return false;
}

export class DomTranslator {
	private dictionary: CompiledDictionary | null = null;
	private observer: MutationObserver | null = null;
	private titleObserver: MutationObserver | null = null;
	private texts = new WeakMap<Node, Rec>();
	private attrs = new WeakMap<Element, Map<string, Rec>>();
	private titleRec: Rec | null = null;
	/** Untranslated visible texts, filled only in debug mode (see enableDebug). */
	readonly missing = new Set<string>();
	private debug = false;

	enableDebug(on = true) { this.debug = on; }

	/** Translate `root` (default: the whole body) now, and follow later changes. */
	start(dictionary: CompiledDictionary, doc: Document = document) {
		this.stop(doc);
		this.dictionary = dictionary;
		const body = doc.body;
		this.scan(body);
		this.translateTitle(doc);
		const MO = doc.defaultView?.MutationObserver;
		if (!MO) return;
		this.observer = new MO((records) => this.onMutations(records));
		this.observer.observe(body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: [...TRANSLATED_ATTRIBUTES] });
		const title = doc.querySelector("title");
		if (title) {
			this.titleObserver = new MO(() => this.translateTitle(doc));
			this.titleObserver.observe(title, { childList: true, characterData: true, subtree: true });
		}
	}

	/** Stop following changes and put the original English back. */
	stop(doc: Document = document) {
		this.observer?.disconnect(); this.observer = null;
		this.titleObserver?.disconnect(); this.titleObserver = null;
		if (this.dictionary) this.restore(doc.body, doc);
		this.dictionary = null;
	}

	/** Translate every eligible text and attribute under `root`. */
	scan(root: Node) {
		if (!this.dictionary) return;
		if (root.parentNode && insideSkipped(root.parentNode)) return; // added inside protected content
		this.walk(root, (node) => {
			if (node.nodeType === TEXT_NODE) this.translateTextNode(node);
			else this.translateAttributes(node as Element);
		});
	}

	/** Depth-first walk that never enters a skipped element (explicit stack:
	 * no recursion limit, and the same behavior in every DOM implementation). */
	private walk(root: Node, visit: (node: Node) => void) {
		const stack: Node[] = [root];
		while (stack.length) {
			const node = stack.pop()!;
			if (node.nodeType === ELEMENT_NODE) {
				const el = node as Element;
				if (isMarked(el)) continue;
				if (!INERT_TAGS.has(el.tagName)) visit(node);
				if (hidesContent(el)) continue; // its attributes were handled; its text stays
			} else if (node.nodeType === TEXT_NODE) {
				visit(node);
				continue;
			}
			const children = node.childNodes;
			for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]!);
		}
	}

	private translateTextNode(node: Node) {
		const dictionary = this.dictionary;
		if (!dictionary) return;
		const raw = node.nodeValue ?? "";
		const known = this.texts.get(node);
		if (known && known.fr === raw) return; // our own write
		const fr = translateText(raw, dictionary);
		if (fr === null || fr === raw) {
			if (known) this.texts.delete(node);
			if (fr === null && this.debug && /[A-Za-z]{3}/.test(raw)) this.missing.add(raw.replace(/\s+/g, " ").trim());
			return;
		}
		this.texts.set(node, { en: raw, fr });
		node.nodeValue = fr;
	}

	private translateAttributes(el: Element) {
		const dictionary = this.dictionary;
		if (!dictionary) return;
		for (const name of TRANSLATED_ATTRIBUTES) {
			const raw = el.getAttribute(name);
			if (raw === null) continue;
			this.translateAttribute(el, name, raw);
		}
	}

	private translateAttribute(el: Element, name: string, raw: string) {
		const dictionary = this.dictionary;
		if (!dictionary) return;
		const known = this.attrs.get(el)?.get(name);
		if (known && known.fr === raw) return;
		const fr = translateText(raw, dictionary);
		if (fr === null || fr === raw) {
			if (known) this.attrs.get(el)?.delete(name);
			if (fr === null && this.debug && /[A-Za-z]{3}/.test(raw)) this.missing.add(raw.replace(/\s+/g, " ").trim());
			return;
		}
		let map = this.attrs.get(el);
		if (!map) { map = new Map(); this.attrs.set(el, map); }
		map.set(name, { en: raw, fr });
		el.setAttribute(name, fr);
	}

	private translateTitle(doc: Document) {
		const dictionary = this.dictionary;
		if (!dictionary) return;
		const raw = doc.title;
		if (this.titleRec && this.titleRec.fr === raw) return;
		const fr = translateText(raw, dictionary);
		if (fr === null || fr === raw) { this.titleRec = null; return; }
		this.titleRec = { en: raw, fr };
		doc.title = fr;
	}

	private onMutations(records: MutationRecord[]) {
		for (const record of records) {
			if (record.type === "characterData") {
				if (record.target.nodeType === TEXT_NODE && !insideSkipped(record.target)) this.translateTextNode(record.target);
			} else if (record.type === "attributes") {
				const el = record.target as Element;
				const name = record.attributeName;
				if (name && !insideSkipped(el, true)) {
					const raw = el.getAttribute(name);
					if (raw !== null) this.translateAttribute(el, name, raw);
				}
			} else {
				for (const added of Array.from(record.addedNodes)) {
					if (added.nodeType === TEXT_NODE) { if (!insideSkipped(added)) this.translateTextNode(added); }
					else if (added.nodeType === ELEMENT_NODE) this.scan(added);
				}
			}
		}
	}

	/** Put the remembered English back wherever our French is still showing. */
	private restore(root: Node, doc: Document) {
		this.walk(root, (node) => {
			if (node.nodeType === TEXT_NODE) {
				const rec = this.texts.get(node);
				if (rec && node.nodeValue === rec.fr) node.nodeValue = rec.en;
			} else {
				const el = node as Element;
				const map = this.attrs.get(el);
				if (!map) return;
				for (const [name, rec] of map) if (el.getAttribute(name) === rec.fr) el.setAttribute(name, rec.en);
			}
		});
		this.texts = new WeakMap();
		this.attrs = new WeakMap();
		if (this.titleRec && doc.title === this.titleRec.fr) doc.title = this.titleRec.en;
		this.titleRec = null;
	}
}

/** One translator per page. */
export const domTranslator = new DomTranslator();
