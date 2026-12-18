"use client";

/**
 * One course, one screen at a time: the transcript read as a deck. All the
 * session mechanics are the classic chat's (useChatSession); only the
 * presentation differs.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useChatSession } from "@/components/session";
import { useServerEvent, useServerResync } from "@/components/server-events";
import { clearOpeningPrompt, readOpeningPromptEntry, stashOpeningPrompt } from "@/components/opening-prompt";
import { MessageResponse } from "@/components/ai-elements/message";
import { derivedNodeStatus, derivePlanStatuses, pendingQuestionOf, type LhMessage, type PlanTree } from "@/src/core";
import { cn } from "@/lib/utils";
import { deckOf } from "./deck";
import { Action, Screen, fieldClass } from "./parts";
import { QuestionScreen } from "./question";

/** Prerequisites first; ties keep the order the tutor wrote. */
function pathOrder(tree: PlanTree) {
	const done = new Set<string>();
	const order: PlanTree["nodes"] = [];
	while (order.length < tree.nodes.length) {
		const next = tree.nodes.find((n) => !done.has(n.id) && tree.edges.every((e) => e.to !== n.id || done.has(e.from)))
			?? tree.nodes.find((n) => !done.has(n.id))!;
		done.add(next.id);
		order.push(next);
	}
	return order;
}

const indexKey = (chatId: string) => `lh.mobile.screen.${chatId}`;

export function MobileSession({
	chatId, title, initialMessages, initialError, initiallyInFlight, initialTree,
}: {
	chatId: string;
	title: string;
	initialMessages: LhMessage[];
	initialError?: string;
	initiallyInFlight?: boolean;
	initialTree?: PlanTree;
}) {
	const {
		messages, nativeMessages, status, error, send, submitAnswer, continueIfOwed, readRecord, resumeStream, setReattachSettled,
	} = useChatSession({ chatId, initialMessages, initialError, initiallyInFlight });
	const busy = status === "submitted" || status === "streaming";
	const [tree, setTree] = useState(initialTree);
	const [showPath, setShowPath] = useState(false);
	const [reply, setReply] = useState("");
	const [index, setIndex] = useState<number | null>(null);

	const items = useMemo(() => deckOf(messages), [messages]);
	const pending = pendingQuestionOf(nativeMessages);

	// The same turn-discovery seams as the classic chat: a turn the server
	// starts on its own (probe → lesson, background work) is attached live.
	const sync = useCallback(async () => {
		const record = await readRecord({ adoption: "replace" });
		if (record) continueIfOwed(record.messages);
	}, [readRecord, continueIfOwed]);
	const busyRef = useRef(busy);
	busyRef.current = busy;
	setReattachSettled(() => void sync());
	useServerEvent("turn-started", (p) => {
		if (p.chatId === chatId && !busyRef.current) resumeStream();
	});
	useServerEvent("turn-settled", (p) => {
		if (p.chatId === chatId && !busyRef.current) void sync();
	});
	useServerResync(() => {
		if (!busyRef.current) void sync();
	});

	// Once per mount: send the form's opening message, or finish an owed turn.
	const opened = useRef(false);
	useEffect(() => {
		if (opened.current) return;
		opened.current = true;
		const prompt = readOpeningPromptEntry(chatId);
		if (initialMessages.some((m) => m.role === "user" || m.role === "assistant")) {
			clearOpeningPrompt(chatId);
			if (!initiallyInFlight) continueIfOwed(initialMessages);
		} else if (prompt && !prompt.attempted && !initiallyInFlight) {
			stashOpeningPrompt(chatId, prompt.text, true);
			void send({ type: "text", text: prompt.text });
		}
		// mount-only by design
	}, []);

	useEffect(() => {
		if (busy) return;
		fetch(`/api/chats/${chatId}`)
			.then((r) => r.json())
			.then((record: { tree?: PlanTree }) => setTree(record.tree))
			.catch(() => {});
	}, [busy, chatId]);

	// Start on the screen left last time, else on the question waiting or the
	// first thing after the last answer.
	useEffect(() => {
		if (index !== null || items.length === 0) return;
		let stored = NaN;
		try { stored = Number(sessionStorage.getItem(indexKey(chatId)) ?? NaN); } catch {}
		const answered = items.reduce((last, item, i) => (item.kind === "question" && item.answer ? i : last), -1);
		setIndex(Number.isInteger(stored) && stored >= 0 && stored <= items.length ? stored : answered + 1);
	}, [items, index, chatId]);

	const at = Math.min(index ?? 0, items.length);
	const go = (next: number) => {
		const clamped = Math.max(0, Math.min(items.length, next));
		setIndex(clamped);
		try { sessionStorage.setItem(indexKey(chatId), String(clamped)); } catch {}
	};

	const touch = useRef<{ x: number; y: number } | null>(null);
	const item = items[at];

	const header = (
		<>
			<button type="button" className="py-2 font-semibold disabled:opacity-30" disabled={at === 0} onClick={() => go(at - 1)}>‹ Back</button>
			<span className="lh-no-translate min-w-0 flex-1 truncate text-center text-sm text-muted-foreground">{title}</span>
			{tree && <button type="button" className="py-2 font-semibold" onClick={() => setShowPath(true)}>Path</button>}
			<Link href="/m" className="py-2 font-semibold">Home</Link>
		</>
	);

	if (showPath && tree) {
		const statuses = derivePlanStatuses(tree, messages);
		return (
			<Screen
				header={<span className="w-full text-center text-sm text-muted-foreground">Your path</span>}
				footer={<Action primary onClick={() => setShowPath(false)}>Continue</Action>}
			>
				<ol className="flex flex-col gap-2">
					{pathOrder(tree).map((node, i) => (
						<li key={node.id} className={cn("flex items-baseline justify-between gap-3 rounded-2xl border bg-card px-3.5 py-3", derivedNodeStatus(statuses, node.id) === "current" ? "border-2 border-foreground" : "border-border")}>
							<span className="lh-no-translate min-w-0">{i + 1}. {node.title}</span>
							<span className="shrink-0 text-sm text-muted-foreground">
								{derivedNodeStatus(statuses, node.id) === "current" ? "You are here" : derivedNodeStatus(statuses, node.id) === "visited" ? "Seen" : "Coming"}
							</span>
						</li>
					))}
				</ol>
			</Screen>
		);
	}

	if (item?.kind === "question") {
		const waiting = !item.answer && pending && item.id === `q-${pending.toolCallId}`;
		return (
			<QuestionScreen
				key={item.id}
				tool={item.tool}
				toolCallId={item.id.slice(2)}
				input={item.input}
				answer={item.answer}
				header={header}
				onSubmit={waiting && !busy ? (answer) => submitAnswer(pending.tool, pending.toolCallId, answer, pending.key) : undefined}
				onNext={() => go(at + 1)}
			/>
		);
	}

	if (item) {
		const next = items[at + 1];
		return (
			<Screen
				header={header}
				footer={<Action primary onClick={() => go(at + 1)}>{next?.kind === "question" && !next.answer ? "Check I understood" : "Next"}</Action>}
			>
				<div
					className="min-h-full"
					onTouchStart={(e) => { touch.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY }; }}
					onTouchEnd={(e) => {
						const start = touch.current;
						touch.current = null;
						if (!start) return;
						const dx = e.changedTouches[0]!.clientX - start.x;
						if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(e.changedTouches[0]!.clientY - start.y)) return;
						// A wide table or formula scrolls sideways itself.
						if ((e.target as Element).closest("table, pre, .katex")) return;
						go(dx < 0 ? at + 1 : at - 1);
					}}
				>
					{item.kind === "card" && <MessageResponse key={item.id}>{item.markdown}</MessageResponse>}
					{item.kind === "mine" && (<><p className="mb-1 text-sm text-muted-foreground">You</p><p className="lh-no-translate whitespace-pre-wrap">{item.text}</p></>)}
					{item.kind === "plan" && (
						<>
							<p className="mb-3 text-xl font-bold">Your path is ready</p>
							<Action onClick={() => setShowPath(true)}>See my path</Action>
						</>
					)}
					{item.kind === "classic" && (
						<>
							<p className="mb-3">This part is only shown in the classic interface for now.</p>
							<Link href={`/chat/${chatId}`} className="block rounded-2xl border border-border bg-card py-3.5 text-center font-semibold">Open it</Link>
						</>
					)}
				</div>
			</Screen>
		);
	}

	// Past the last screen: the tutor is writing, something failed, or it is
	// the learner's turn to speak.
	const write = (text: string) => {
		setReply("");
		void send({ type: "text", text });
	};
	return (
		<Screen
			header={header}
			footer={
				busy ? undefined : error ? (
					<Action primary onClick={() => void send({ type: "retry" })}>Retry</Action>
				) : pending ? undefined : (
					<>
						<Action primary disabled={!reply.trim()} onClick={() => write(reply.trim())}>Send</Action>
						<Action onClick={() => write("Continue.")}>Continue the course</Action>
					</>
				)
			}
		>
			{busy ? (
				<p role="status" className="animate-pulse text-muted-foreground">The tutor is writing…</p>
			) : error ? (
				<p role="alert" className="text-error">{error.message}</p>
			) : (
				<>
					<label htmlFor="m-reply" className="mb-2 block font-semibold">Answer the tutor or ask a question</label>
					<textarea id="m-reply" rows={5} className={fieldClass} value={reply} onChange={(e) => setReply(e.target.value)} />
				</>
			)}
		</Screen>
	);
}
