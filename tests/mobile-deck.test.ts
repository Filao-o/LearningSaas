import assert from "node:assert/strict";
import { it } from "node:test";
import { deckOf, splitCards } from "../components/mobile/deck.ts";

const long = "mot ".repeat(80).trim();

it("splits into cards without losing anything", () => {
	const source = `Intro.\n\n## Titre\n\n${long}\n\n${long}\n\n\`\`\`js\na()\n\nb()\n\`\`\`\n\n$$\nx\n\n=1\n$$`;
	const cards = splitCards(source);
	assert.equal(cards.join("\n\n"), source);
	assert.equal(cards[0], "Intro.");
	assert.ok(cards[1]!.startsWith("## Titre\n\nmot"), "a heading stays with its text");
	assert.ok(cards.length >= 3);
	assert.ok(cards.some((c) => c.includes("a()\n\nb()")), "a code fence stays whole");
	assert.ok(cards.some((c) => c.includes("x\n\n=1")), "display math stays whole");
});

it("keeps what a colon announces on the same card", () => {
	assert.equal(splitCards(`${long}:\n\n${long}`).length, 1);
});

it("reads a transcript as cards and questions, hiding the opening message", () => {
	const items = deckOf([
		{ id: "u", role: "user", parts: [{ type: "text", text: "Je veux apprendre X" }] },
		{ id: "a", role: "assistant", parts: [
			{ type: "step-start" },
			{ type: "reasoning", text: "hmm" },
			{ type: "text", text: "Une idée." },
			{ type: "tool-quiz", toolCallId: "t1", state: "output-available", input: {}, output: { answeredAt: "now" } },
			{ type: "tool-quiz", toolCallId: "t2", state: "input-available", input: {} },
			{ type: "tool-quiz", toolCallId: "t3", state: "output-error", input: {} },
			{ type: "tool-demo", toolCallId: "d", state: "output-available" },
		] },
		{ id: "u2", role: "user", parts: [{ type: "text", text: "Encore" }] },
	] as never);
	assert.deepEqual(items.map((i) => i.kind), ["card", "question", "question", "classic", "mine"]);
	assert.equal(items[1]!.kind === "question" && !!items[1]!.answer, true);
	assert.equal(items[2]!.id, "q-t2");
});
