import { notFound } from "next/navigation";
import { MobileSession } from "@/components/mobile/session";
import { getChat, isTurnRunning, turnFailure } from "@/src/server";

export const dynamic = "force-dynamic";

export default async function MobileChatPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const chat = getChat(id);
	if (!chat) notFound();
	return (
		<MobileSession
			key={chat.id}
			chatId={chat.id}
			title={chat.title}
			initialMessages={chat.messages}
			initialError={turnFailure(chat.id)}
			initiallyInFlight={isTurnRunning(chat.id)}
			initialTree={chat.tree}
		/>
	);
}
