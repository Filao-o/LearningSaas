import { MobileHub } from "@/components/mobile/hub";
import { slotsConfigured } from "@/src/core";
import { readSettingsRecord } from "@/src/server";

export const dynamic = "force-dynamic";

export default function MobileHomePage() {
	return <MobileHub configured={slotsConfigured(readSettingsRecord()?.models)} />;
}
