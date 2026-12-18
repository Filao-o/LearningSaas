/**
 * The mobile screens' one data shape: a session read as a deck — lesson
 * cards, questions, and the few other things worth a screen — in transcript
 * order. Pure (no React), so it is testable on its own.
 */
import type { LhViewMessage, QuestionAnswerData } from "../../src/core/index.ts";

export type DeckItem =
	| { kind: "card"; id: string; markdown: string }
	| { kind: "mine"; id: string; text: string }
	| { kind: "question"; id: string; tool: string; input: unknown; answer?: QuestionAnswerData }
	/** Something only the classic interface can show (demo, figure, exercise). */
	| { kind: "classic"; id: string }
	| { kind: "plan"; id: string };

const QUESTION_PARTS = new Set(["tool-quiz", "tool-probe", "tool-ask_user_question", "tool-explain", "tool-recall"]);
const CLASSIC_PARTS = new Set(["tool-demo", "tool-visual", "tool-show_image", "tool-problem"]);
/** A card stops taking more blocks past this length. Nothing is ever cut. */
const CARD_LENGTH = 420;

/** Markdown blocks separated by blank lines; fenced code and display math stay whole. */
function blocksOf(markdown: string): string[] {
	const blocks: string[] = [];
	let lines: string[] = [];
	let fence: string | null = null;
	const flush = () => {
		if (lines.length) blocks.push(lines.join("\n"));
		lines = [];
	};
	for (const line of markdown.split(/\r?\n/)) {
		const marker = /^\s*(```+|~~~+|\$\$)/.exec(line)?.[1];
		if (fence) {
			lines.push(line);
			if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null;
			continue;
		}
		if (marker && !(marker === "$$" && line.trim().length > 2 && line.trim().endsWith("$$"))) fence = marker;
		if (!fence && !line.trim()) flush();
		else lines.push(line);
	}
	flush();
	return blocks;
}

/** The whole text as cards: a heading opens a card, long runs are divided
 * between blocks. Joining the cards gives back every block, in order. */
export function splitCards(markdown: string): string[] {
	const cards: string[][] = [];
	let length = 0;
	/** A heading, or a sentence announcing what follows, keeps the next block. */
	let holds = false;
	for (const block of blocksOf(markdown)) {
		const heading = /^#{1,4}\s/.test(block);
		if (!cards.length || (!holds && (heading || length + block.length > CARD_LENGTH))) {
			cards.push([]);
			length = 0;
		}
		cards[cards.length - 1]!.push(block);
		length += block.length;
		holds = (heading && !block.includes("\n")) || /:\s*$/.test(block);
	}
	return cards.map((card) => card.join("\n\n"));
}

export function deckOf(messages: readonly LhViewMessage[]): DeckItem[] {
	const items: DeckItem[] = [];
	let opening = true;
	for (const message of messages) {
		message.parts.forEach((part, index) => {
			const id = `${message.id}-${index}`;
			if (part.type === "text") {
				const text = (part.text ?? "").trim();
				if (!text) return;
				if (message.role === "user") {
					// The first message is the form's own summary.
					// "Continue." is the button's own message, not worth a screen.
					if (!opening && text !== "Continue.") items.push({ kind: "mine", id, text });
					opening = false;
					return;
				}
				splitCards(text).forEach((markdown, card) => items.push({ kind: "card", id: `${id}-${card}`, markdown }));
				return;
			}
			if (part.state === "output-error" || part.state === "input-streaming") return;
			if (part.pluginQuestion || part.pluginProblem || CLASSIC_PARTS.has(part.type)) items.push({ kind: "classic", id });
			else if (part.type === "tool-plan_init") items.push({ kind: "plan", id });
			else if (QUESTION_PARTS.has(part.type) && part.toolCallId) {
				const output = part.output as QuestionAnswerData | undefined;
				items.push({
					kind: "question",
					// Keyed by the call: the same screen before and after answering.
					id: `q-${part.toolCallId}`,
					tool: part.type.slice("tool-".length),
					input: part.input,
					...(part.state === "output-available" && output?.answeredAt ? { answer: output } : {}),
				});
			}
		});
	}
	return items;
}
