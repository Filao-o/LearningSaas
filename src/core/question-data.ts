/** The canonical QuestionData of one posed native question, shared by the
 * classic dock and the mobile screens. Quiz options are shuffled from the
 * toolCallId, so position never leaks correctness and reloads keep the order. */
import { toolQuestionKind } from "./pending.ts";
import {
	normalizeQuizType, questionDisplayOptions, resolveCorrect,
	type AskToolInput, type ExplainToolInput, type QuestionData, type QuestionMode, type QuizToolInput,
} from "./question-core.ts";

export function questionDataOf(toolName: string, toolCallId: string, rawInput: unknown): QuestionData {
	const kind = toolQuestionKind(toolName);
	const input = rawInput as QuizToolInput & AskToolInput & ExplainToolInput;
	const quizInput = kind === "quiz" ? (input as QuizToolInput) : null;
	const askInput = kind === "ask" ? (input as AskToolInput) : null;
	const explainInput = kind === "explain" ? (input as ExplainToolInput) : null;
	const multi = input instanceof Object && "multiSelect" in input ? input.multiSelect === true : false;
	const mode: QuestionMode =
		kind === "quiz"
			? multi
				? "multi-select"
				: "single-select"
			: askInput?.options?.length
				? multi
					? "multi-select"
					: "single-select"
					: "text";
	const { options: ordered, optionOrder } = questionDisplayOptions(quizInput?.options ?? askInput?.options, kind, multi, toolCallId);
	const q: QuestionData = {
		id: toolCallId,
		kind,
		// The role (owner 2026-10-03): predict questions gate by it in the
		// view (never collapsed) and the answered card tucks the explanation.
		questionType: kind === "quiz" ? normalizeQuizType((input as { type?: unknown }).type) : undefined,
		question: input.question,
		context: input.details,
		mode,
		options: ordered,
		optionOrder,
		createdAt: new Date().toISOString(),
	};
	if (quizInput) {
		const resolved = resolveCorrect(quizInput.correctAnswer, ordered);
		if (resolved.error) console.error("[quiz] correctAnswer did not resolve:", resolved.error);
		q.correctIndices = resolved.indices;
		q.explanation = quizInput.explanation;
	}
	if (explainInput) {
		// The commitment rides the question data (never sent to the
		// client before answering) and snapshots into the answer at submit.
		// One field, reasoning included — no separate explanation
		// (owner ruling 2026-09-27).
		q.committedAnswer = explainInput.correctAnswer;
	}
	return q;
}
