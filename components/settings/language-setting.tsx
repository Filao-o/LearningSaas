"use client";

import type { AppLanguageSetting } from "@/src/core";
import { useLanguage } from "@/components/i18n/language";
import { SettingsRow, ThinSelect } from "./controls.tsx";

/** Fork addition: Settings → General → Language. */
export function LanguageSetting({ value, onChange }: { value: AppLanguageSetting; onChange: (next: AppLanguageSetting) => void }) {
	const { setSetting } = useLanguage();
	return (
		<SettingsRow
			label="Language"
			hint="Interface language. With Français, the teacher also replies in French."
			testid="row-language"
		>
			<ThinSelect<AppLanguageSetting>
				ariaLabel="Language"
				testid="select-language"
				value={value}
				options={[
					{ value: "auto", label: "Automatic" },
					{ value: "en", label: "English" },
					{ value: "fr", label: "Français" },
				]}
				onChange={(next) => { setSetting(next); onChange(next); }}
			/>
		</SettingsRow>
	);
}
