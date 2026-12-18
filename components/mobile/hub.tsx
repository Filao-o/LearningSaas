"use client";

/** Mobile home: the three spaces, the sessions to resume, and the short form
 * that opens a course. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { stashOpeningPrompt } from "@/components/opening-prompt";
import { useLanguage } from "@/components/i18n/language";
import type { ChatListItem } from "@/src/core";
import { Action, Screen, Three, fieldClass } from "./parts";

const LEVELS = ["I'm new to it", "I know the basics", "I practise it"] as const;

/** The opening message the tutor receives, in the learner's language. */
export function openingMessage(language: "en" | "fr", subject: string, goal: string, level: number): string {
	const fr = language === "fr";
	const levels = fr ? ["je débute", "j'ai des bases", "je pratique déjà"] : LEVELS.map((l) => l.toLowerCase());
	const lines = fr
		? [`Je veux apprendre : ${subject}`, ...(goal ? [`À la fin, je veux savoir : ${goal}`] : []), `Mon niveau estimé : ${levels[level]}. Vérifie-le avec quelques questions avant de commencer.`]
		: [`I want to learn: ${subject}`, ...(goal ? [`By the end I want to be able to: ${goal}`] : []), `My estimated level: ${levels[level]}. Check it with a few questions before starting.`];
	return lines.join("\n");
}

export function MobileHub({ configured }: { configured: boolean }) {
	const router = useRouter();
	const { language } = useLanguage();
	const [form, setForm] = useState(false);
	const [subject, setSubject] = useState("");
	const [goal, setGoal] = useState("");
	const [level, setLevel] = useState<number | null>(null);
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState(false);
	const [sessions, setSessions] = useState<ChatListItem[]>([]);

	useEffect(() => {
		fetch("/api/chats")
			.then((r) => r.json())
			.then((body: { chats: ChatListItem[] }) => setSessions(body.chats.filter((c) => c.kind !== "practice").slice(0, 5)))
			.catch(() => {});
	}, []);

	const start = async () => {
		setBusy(true);
		setFailed(false);
		try {
			const res = await fetch("/api/chats", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ title: subject.trim() }),
			});
			const { id } = (await res.json()) as { id?: string };
			if (!res.ok || !id || !stashOpeningPrompt(id, openingMessage(language, subject.trim(), goal.trim(), level!))) throw new Error();
			router.push(`/m/chat/${id}`);
		} catch {
			setFailed(true);
			setBusy(false);
		}
	};

	if (form) {
		return (
			<Screen
				header={<button type="button" className="py-2 font-semibold" onClick={() => setForm(false)}>‹ Back</button>}
				footer={
					<>
						{failed && <p role="alert" className="text-error text-sm">Couldn’t start the course. Try again.</p>}
						<Action primary disabled={busy || !subject.trim() || level === null} onClick={start}>Start</Action>
					</>
				}
			>
				<h1 className="mb-4 text-2xl font-bold">Three things to start well</h1>
				<label htmlFor="m-subject" className="mb-1.5 block font-semibold">Subject</label>
				<input id="m-subject" className={fieldClass} value={subject} onChange={(e) => setSubject(e.target.value)} />
				<label htmlFor="m-goal" className="mt-4 mb-1.5 block font-semibold">By the end I want to be able to…</label>
				<textarea id="m-goal" rows={3} className={fieldClass} value={goal} onChange={(e) => setGoal(e.target.value)} />
				<p className="mt-4 mb-1.5 font-semibold">My level</p>
				<Three labels={LEVELS} value={level} onChange={setLevel} />
				<p className="mt-3 text-[15px] text-muted-foreground">A few questions will check your level.</p>
			</Screen>
		);
	}

	const tile = "block w-full rounded-2xl border border-border bg-card px-4 py-4 text-left disabled:opacity-50";
	return (
		<Screen header={<span className="w-full text-center text-sm text-muted-foreground">LearningSaas</span>}>
			<h1 className="mb-4 text-3xl font-bold">What do you want to learn?</h1>
			{!configured && <p className="mb-3 text-error text-sm">Choose your models first in the classic interface, under Settings.</p>}
			<div className="flex flex-col gap-2.5">
				<button type="button" className={tile} disabled={!configured} onClick={() => setForm(true)}>
					<span className="block text-xl font-bold">Course</span>
					<span className="text-[15px] text-muted-foreground">Learn a new subject with the tutor</span>
				</button>
				<button type="button" className={tile} disabled>
					<span className="block text-xl font-bold">Practice</span>
					<span className="text-[15px] text-muted-foreground">Coming soon to this screen</span>
				</button>
				<button type="button" className={tile} disabled>
					<span className="block text-xl font-bold">Review</span>
					<span className="text-[15px] text-muted-foreground">Coming soon to this screen</span>
				</button>
			</div>
			{sessions.length > 0 && <p className="mt-6 mb-2 font-semibold">Resume</p>}
			<div className="flex flex-col gap-2">
				{sessions.map((session) => (
					<Link key={session.id} href={`/m/chat/${session.id}`} className="lh-no-translate truncate rounded-xl border border-border px-3 py-3">
						{session.title}
					</Link>
				))}
			</div>
			<Link href="/" className="mt-6 block py-2 text-[15px] text-muted-foreground underline">Classic interface</Link>
		</Screen>
	);
}
