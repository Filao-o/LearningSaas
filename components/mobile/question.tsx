"use client";

/** One question, one screen: choose, say how sure, validate, read why. */
import { useState, type ReactNode } from "react";
import { MessageResponse } from "@/components/ai-elements/message";
import {
	buildAnswer, emptyDockSelection, questionDataOf, toggleOption, toggleOther,
	type DockSelection, type QuestionAnswerData, type QuestionData,
} from "@/src/core";
import { cn } from "@/lib/utils";
import { Action, Screen, Three, fieldClass } from "./parts";

const CONFIDENCE_LABELS = ["Not sure", "Fairly sure", "Certain"] as const;
/** The three buttons as the probability the tutor reads. */
export const CONFIDENCE_VALUES = [30, 70, 90] as const;

function Md({ children }: { children: string }) {
	return <MessageResponse>{children}</MessageResponse>;
}

export function QuestionScreen({
	tool, toolCallId, input, answer, header, onSubmit, onNext,
}: {
	tool: string;
	toolCallId: string;
	input: unknown;
	/** Present once answered. */
	answer?: QuestionAnswerData;
	header: ReactNode;
	/** Absent when this question is no longer the one waiting. */
	onSubmit?: (answer: QuestionAnswerData) => void;
	onNext: () => void;
}) {
	const [question] = useState<QuestionData>(() => questionDataOf(tool, toolCallId, input));
	const [selection, setSelection] = useState<DockSelection>(emptyDockSelection);
	const [confidence, setConfidence] = useState<number | null>(null);
	const [text, setText] = useState("");
	const [other, setOther] = useState("");
	const [thinking, setThinking] = useState("");
	const [showThinking, setShowThinking] = useState(false);

	const textMode = question.mode === "text";
	const mode = question.mode === "multi-select" ? "multi-select" : "single-select";
	const graded = question.kind === "quiz";
	const chosen = textMode
		? text.trim().length > 0
		: selection.dontKnow || selection.selected.size > 0 || (selection.otherSelected && other.trim().length > 0);
	const ready = chosen && (!graded || selection.dontKnow || confidence !== null);

	const submit = () => {
		onSubmit?.(buildAnswer(question, {
			dontKnow: selection.dontKnow,
			values: [...selection.selected].map((i) => question.options[i]!.value),
			other: selection.otherSelected ? other : undefined,
			text: textMode ? text : undefined,
			thinking: textMode ? undefined : thinking.trim() || undefined,
			confidence: graded && confidence !== null ? CONFIDENCE_VALUES[confidence] : undefined,
		}, tool));
	};

	const picked = new Set(answer?.answers.map((a) => a.index));
	const right = new Set(answer?.correctIndices);
	const row = "flex w-full items-start gap-3 rounded-2xl border px-3 py-3 text-left";

	return (
		<Screen
			header={header}
			footer={
				answer ? (
					<Action primary onClick={onNext}>Next</Action>
				) : onSubmit ? (
					<>
						{graded && !selection.dontKnow && <Three labels={CONFIDENCE_LABELS} value={confidence} onChange={setConfidence} />}
						<Action primary disabled={!ready} onClick={submit}>Validate</Action>
					</>
				) : (
					<Action onClick={onNext}>Next</Action>
				)
			}
		>
			<div className="mb-3 font-semibold"><Md>{question.question}</Md></div>
			{question.context && <div className="mb-3 text-muted-foreground"><Md>{question.context}</Md></div>}

			{!textMode && (
				<div className="flex flex-col gap-2">
					{question.options.map((option, index) => {
						const on = answer ? picked.has(index + 1) : selection.selected.has(index);
						const good = !!answer && graded && right.has(index + 1);
						const wrong = !!answer && graded && on && !right.has(index + 1);
						return (
							<button
								key={option.value}
								type="button"
								aria-pressed={on}
								disabled={!!answer || !onSubmit}
								onClick={() => setSelection((current) => toggleOption(mode, current, index))}
								className={cn(row, "bg-card", good ? "border-success" : wrong ? "border-error" : on ? "border-foreground" : "border-border")}
							>
								<span aria-hidden className={cn("mt-0.5 grid size-6 shrink-0 place-items-center border-2 text-sm", mode === "multi-select" ? "rounded-md" : "rounded-full", good ? "border-success text-success" : wrong ? "border-error text-error" : on ? "border-foreground bg-foreground text-background" : "border-border")}>
									{good ? "✓" : wrong ? "✕" : on ? "✓" : ""}
								</span>
								<span className="min-w-0 flex-1">
									<span className="block"><Md>{option.label}</Md></span>
									{option.description && <span className="block text-[15px] text-muted-foreground">{option.description}</span>}
								</span>
							</button>
						);
					})}
					{!answer && onSubmit && graded && (
						<button
							type="button"
							aria-pressed={selection.dontKnow}
							onClick={() => setSelection((current) => ({ selected: new Set(), otherSelected: false, dontKnow: !current.dontKnow }))}
							className={cn(row, "border-dashed text-muted-foreground", selection.dontKnow ? "border-foreground" : "border-border")}
						>
							I don’t know
						</button>
					)}
					{!answer && onSubmit && question.kind === "ask" && (
						<input
							aria-label="Other answer"
							placeholder="Other answer…"
							className={fieldClass}
							value={other}
							onChange={(e) => {
								setOther(e.target.value);
								setSelection((current) => (current.otherSelected ? current : toggleOther(mode, current)));
							}}
						/>
					)}
				</div>
			)}

			{textMode && !answer && onSubmit && (
				<textarea aria-label="Your answer" rows={5} placeholder="Your answer" className={fieldClass} value={text} onChange={(e) => setText(e.target.value)} />
			)}

			{!textMode && !answer && onSubmit && (
				<>
					<button type="button" className="py-3 text-[15px] font-semibold underline" onClick={() => setShowThinking((v) => !v)}>
						{showThinking ? "Hide the note" : "Add a note"}
					</button>
					{showThinking && (
						<textarea aria-label="Your reasoning" rows={3} placeholder="Your reasoning, what bothers you…" className={fieldClass} value={thinking} onChange={(e) => setThinking(e.target.value)} />
					)}
				</>
			)}

			{answer && (
				<div ref={(node) => node?.scrollIntoView?.({ block: "nearest" })} className="mt-3 rounded-2xl border border-border bg-card p-3.5">
					{graded && <p className={cn("mb-2 font-bold", answer.correct ? "text-success" : "text-error")}>{answer.correct ? "Correct" : "Not quite"}</p>}
					{textMode && (answer.text ?? answer.other) && <p className="lh-no-translate mb-2">{answer.text ?? answer.other}</p>}
					{!textMode && answer.other && <p className="lh-no-translate mb-2">{answer.other}</p>}
					{answer.explanation && <Md>{answer.explanation}</Md>}
					{answer.committed && (<><p className="mb-1 font-semibold">Expected answer</p><Md>{answer.committed}</Md></>)}
				</div>
			)}
		</Screen>
	);
}
